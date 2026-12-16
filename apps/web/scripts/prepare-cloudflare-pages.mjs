import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiEndpoint, checkApiOrigin, preparePages } from './prepare-pages.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const legacyUrl = new URL('https://youplala.github.io/parisgo/');
const parisGoUrl = new URL('https://parisgo.eliebrosset.com/');
const parisdleUrl = new URL('https://parisdle.eliebrosset.com/');

// Mesure d'audience Umami, auto-hébergée et sans cookie (voir la notice de confidentialité).
// `data-domains` ignore les aperçus *.pages.dev et le développement local ; `data-exclude-hash` retire
// le code d’un salon privé des adresses mesurées.
export const analyticsScript = 'https://stats.eliebrosset.com/m.js';
const analytics = {
  parisgo: { websiteId: 'aa274a2e-2a5d-40d0-8e9a-3dcb14f08667', host: parisGoUrl.host },
  parisdle: { websiteId: 'c4d928c2-9dbd-48c2-b0f5-a1693c4a99b4', host: parisdleUrl.host },
};

function withAnalytics(html, { websiteId, host }) {
  if (!html.includes('</head>') || html.includes(analyticsScript)) return html;
  return html.replace('</head>', `  <script defer src="${analyticsScript}" data-website-id="${websiteId}"`
    + ` data-domains="${host}" data-do-not-track="true" data-exclude-hash="true"></script>\n  <script type="module" src="/assets/clicks.mjs"></script>\n</head>`);
}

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
  const canonicalGameRoutes = ['', 'history/', 'regles/', 'salon/'];
  await Promise.all([
    ...marketingPages.map((file) => rewrite(parisGo, file, (contents) => rewritePublicUrls(contents)
      .replace(/href="(?:\.\.\/)?play\//g, `href="${parisdleUrl.href}`)
      .replaceAll(`"${legacyUrl.pathname}`, '"/'))),
    ...['', 'today/'].map((route) => rewrite(parisdle, route + 'index.html', (contents) => {
      const html = contents.replace(/(<a\b[^>]*\bhref=")\.\.\/(?=["#]|(?:sources|confidentialite|conditions|support)\/)/g,
        `$1${parisGoUrl.href}`);
      return route === '' ? html.replace('<head>', '<head>\n  <meta name="google-site-verification" content="1MAWPDwhjkJob7DukVqIC_X-Lvl2JVHf2jrKTmrljgk" />') : html;
    })),
    rewrite(parisdle, 'salon/index.html', (contents) => contents.replaceAll('href="../../confidentialite/', `href="${parisGoUrl.href}confidentialite/`)),
    rewrite(parisdle, '404.html', (contents) => contents.replaceAll(`"${legacyUrl.pathname}`, '"/')
      .replace('href="/assets/favicon.png?v=montmartre"', 'href="/parisdle-favicon.png?v=viseur"')
      .replaceAll('href="/support/"', `href="${new URL('support/', parisGoUrl).href}"`)),
    rewrite(parisGo, 'robots.txt', rewritePublicUrls),
    rewrite(parisGo, 'sitemap.xml', rewritePublicUrls),
    rewrite(parisGo, 'llms.txt', rewritePublicUrls),
    writeFile(join(parisdle, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${parisdleUrl}sitemap.xml\n`),
    writeFile(join(parisdle, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + canonicalGameRoutes.map((route) => `  <url><loc>${new URL(route, parisdleUrl)}</loc></url>`).join('\n')
      + '\n</urlset>\n'),
  ]);

  for (const [directory, site] of [[parisGo, analytics.parisgo], [parisdle, analytics.parisdle]]) {
    const pages = (await readdir(directory, { recursive: true })).filter((file) => file.endsWith('.html'));
    await Promise.all(pages.map((file) => rewrite(directory, file, (html) => withAnalytics(html, site))));
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apiOrigin = process.env.PARISDLE_API_ORIGIN;
  const api = apiEndpoint(apiOrigin);
  if (api) await checkApiOrigin(api, parisdleUrl.origin);
  await prepareCloudflarePages(join(root, 'public'), join(root, 'dist/cloudflare'), apiOrigin);
}
