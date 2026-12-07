import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiEndpoint, checkApiOrigin, preparePages } from './prepare-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const legacyUrl = new URL('https://youplala.github.io/parisgo/');
const parisGoUrl = new URL('https://parisgo.eliebrosset.com/');
const parisdleUrl = new URL('https://parisdle.eliebrosset.com/');

async function rewrite(directory, file, transform) {
  const path = join(directory, file);
  await writeFile(path, transform(await readFile(path, 'utf8')));
}

function rewritePublicUrls(contents) {
  return contents.replaceAll(legacyUrl.href + 'play/', parisdleUrl.href)
    .replaceAll(legacyUrl.href, parisGoUrl.href)
    .replaceAll(legacyUrl.host + legacyUrl.pathname, parisGoUrl.host + parisGoUrl.pathname);
}

export async function prepareCloudflarePages(source, target, apiOrigin) {
  if (!apiEndpoint(apiOrigin)) throw new Error('PARISDLE_API_ORIGIN est requise pour publier Parisdle.');
  const parisGo = join(target, 'parisgo');
  const parisdle = join(target, 'parisdle');
  await preparePages(source, parisGo, apiOrigin);
  await rm(parisdle, { recursive: true, force: true });
  await mkdir(parisdle, { recursive: true });
  await Promise.all([
    cp(join(parisGo, 'play'), parisdle, { recursive: true }),
    cp(join(parisGo, 'assets'), join(parisdle, 'assets'), { recursive: true }),
    cp(join(parisGo, '404.html'), join(parisdle, '404.html')),
  ]);
  await Promise.all(['play', 'daily'].map((path) => rm(join(parisGo, path), { recursive: true, force: true })));

  const marketingPages = (await readdir(parisGo, { recursive: true })).filter((file) => file.endsWith('.html'));
  const gameRoutes = ['', 'today/', 'history/'];
  await Promise.all([
    ...marketingPages.map((file) => rewrite(parisGo, file, (contents) => rewritePublicUrls(contents)
      .replace(/href="(?:\.\.\/)?play\//g, `href="${parisdleUrl.href}`)
      .replaceAll(`"${legacyUrl.pathname}`, '"/'))),
    ...gameRoutes.map((route) => rewrite(parisdle, route + 'index.html', (contents) => {
      const html = rewritePublicUrls(contents);
      if (route === 'history/') return html;
      return html.replace(/(<a\b[^>]*\bhref=")\.\.\/(?=["#]|(?:sources|confidentialite|conditions|support)\/)/g,
        `$1${parisGoUrl.href}`);
    })),
    rewrite(parisdle, '404.html', (contents) => contents.replaceAll(`"${legacyUrl.pathname}`, '"/')
      .replaceAll('href="/support/"', `href="${new URL('support/', parisGoUrl).href}"`)),
    rewrite(parisGo, 'robots.txt', rewritePublicUrls),
    rewrite(parisGo, 'sitemap.xml', (contents) => rewritePublicUrls(contents).replace(/<url><loc>[^<]+<\/loc><\/url>\n?/g,
      (entry) => entry.includes(parisdleUrl.href) ? '' : entry)),
    writeFile(join(parisdle, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${parisdleUrl}sitemap.xml\n`),
    writeFile(join(parisdle, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + gameRoutes.map((route) => `  <url><loc>${new URL(route, parisdleUrl)}</loc></url>`).join('\n')
      + '\n</urlset>\n'),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apiOrigin = process.env.PARISDLE_API_ORIGIN;
  const api = apiEndpoint(apiOrigin);
  if (api) await checkApiOrigin(api, parisdleUrl.origin);
  await prepareCloudflarePages(join(root, 'public'), join(root, 'dist/cloudflare'), apiOrigin);
}
