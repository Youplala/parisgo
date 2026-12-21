import assert from 'node:assert/strict';
import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { analyticsScript, prepareCloudflarePages } from '../scripts/prepare-cloudflare-pages.mjs';
import { preparePages } from '../scripts/prepare-pages.mjs';

const gameUrl = 'https://parisdle.eliebrosset.com/';

function checkAppLinks(document) {
  const appId = '6799068813';
  const storeUrl = `https://apps.apple.com/fr/app/paris-go/id${appId}`;
  assert.equal(document.querySelector('meta[name="apple-itunes-app"]')?.content, `app-id=${appId}`);
  for (const section of ['.hero', '#app']) {
    const badge = document.querySelector(`${section} a[href="${storeUrl}"] img`);
    assert.equal(badge?.getAttribute('src'), 'assets/app-store-fr.svg', section);
    assert.match(badge.alt, /Télécharger Paris GO.*App Store/);
  }
  const github = document.querySelector('#app a[href="https://github.com/Youplala/parisgo"]');
  assert.equal(github.textContent.trim(), 'Star on GitHub');
  assert.ok(github.querySelector('img[src="assets/github-mark.svg"][alt=""]'));
}

function checkPreview(document, siteName, imageUrl) {
  const og = (key) => document.querySelector(`meta[property="og:${key}"]`)?.content;
  const twitter = (key) => document.querySelector(`meta[name="twitter:${key}"]`)?.content;
  assert.equal(og('site_name'), siteName);
  assert.equal(og('image'), imageUrl);
  assert.equal(og('image:type'), 'image/jpeg');
  assert.equal(og('image:width'), '1200');
  assert.equal(og('image:height'), '630');
  assert.equal(twitter('card'), 'summary_large_image');
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    assert.ok(og(key), key);
    assert.equal(twitter(key), og(key), key);
  }
}

test('the connected Pages build ships the existing interface without answer files', async (t) => {
  const source = fileURLToPath(new URL('../public/', import.meta.url));
  const tmp = await mkdtemp(join(tmpdir(), 'parisdle-pages-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const target = join(tmp, 'pages');
  await preparePages(source, target);
  await access(join(target, 'play/photos.json'));
  await access(join(target, 'play/today/index.html'));
  await preparePages(source, target, 'https://parisdle.example.net');
  for (const file of ['play/photos.json', 'play/daily.mjs', 'play/daily-pool.mjs']) {
    await assert.rejects(access(join(target, file)), { code: 'ENOENT' });
  }
  assert.equal(await readFile(join(target, 'play/index.html'), 'utf8'), await readFile(join(source, 'play/index.html'), 'utf8'));
  const landing = parseHTML(await readFile(join(target, 'index.html'), 'utf8')).document;
  assert.equal(landing.querySelector('.project-nav a:last-child').href, gameUrl);
  checkAppLinks(landing);
  checkPreview(landing, 'Paris GO', 'https://youplala.github.io/parisgo/assets/paris-go-partage.jpg');
  const today = await readFile(join(target, 'play/today/index.html'), 'utf8');
  assert.match(today, /<base href="\.\.\/">/);
  assert.ok(today.includes(`<link rel="canonical" href="${gameUrl}">`));
  const game = parseHTML(await readFile(join(target, 'play/index.html'), 'utf8')).document;
  assert.equal(game.querySelector('link[rel="canonical"]').href, gameUrl);
  const guide = parseHTML(await readFile(join(target, 'play/regles/index.html'), 'utf8')).document;
  assert.equal(guide.querySelector('link[rel="canonical"]').href, gameUrl + 'regles/');
  assert.match(today, /<script type="module" src="game\.js\?v=[^"]+">/);
  await access(join(target, 'play/history/index.html'));
  assert.match(await readFile(join(target, 'play/challenge-config.mjs'), 'utf8'), /https:\/\/parisdle\.example\.net\/api\/challenges/);
  await access(join(target, 'assets/data/vitrine.json'));
  assert.ok(!(await readFile(join(target, 'index.html'), 'utf8')).includes(analyticsScript));
  await assert.rejects(preparePages(source, target, 'http://parisdle.example.net'), /HTTPS/);
});

test('the Cloudflare builds separate the two sites and keep the game catalog private', async (t) => {
  const source = fileURLToPath(new URL('../public/', import.meta.url));
  const tmp = await mkdtemp(join(tmpdir(), 'parisdle-cloudflare-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const appUrl = 'https://parisgo.eliebrosset.com/';
  const apiOrigin = 'https://parisdle.example.net';
  await assert.rejects(prepareCloudflarePages(source, tmp, ''), /PARISDLE_API_ORIGIN/);
  await prepareCloudflarePages(source, tmp, apiOrigin);
  const parisGo = join(tmp, 'parisgo');
  const parisdle = join(tmp, 'parisdle');
  await assert.rejects(access(join(parisGo, 'play')), { code: 'ENOENT' });
  for (const file of ['photos.json', 'daily.mjs', 'daily-pool.mjs']) {
    await assert.rejects(access(join(parisdle, file)), { code: 'ENOENT' });
  }
  const home = await readFile(join(parisGo, 'index.html'), 'utf8');
  assert.ok(home.includes(`<link rel="canonical" href="${appUrl}">`));
  assert.ok(home.includes(`href="${gameUrl}today/"`));
  const game = await readFile(join(parisdle, 'index.html'), 'utf8');
  const missionLink = parseHTML(game).document.querySelector('.mission-invite .go');
  assert.equal(missionLink.href, appUrl + '#refaire');
  assert.equal(missionLink.target, '_blank');
  const landing = parseHTML(home).document;
  assert.equal(landing.getElementById('refaire').dataset.screen, 'camera');
  checkAppLinks(landing);
  for (const [directory, websiteId, host] of [
    [parisGo, 'aa274a2e-2a5d-40d0-8e9a-3dcb14f08667', 'parisgo.eliebrosset.com'],
    [parisdle, 'c4d928c2-9dbd-48c2-b0f5-a1693c4a99b4', 'parisdle.eliebrosset.com'],
  ]) {
    const pages = (await readdir(directory, { recursive: true })).filter((file) => file.endsWith('.html'));
    assert.ok(pages.length > 1);
    await access(join(directory, 'assets/clicks.mjs'));
    for (const page of pages) {
      const { document } = parseHTML(await readFile(join(directory, page), 'utf8'));
      const scripts = document.querySelectorAll(`script[src="${analyticsScript}"]`);
      const base = document.querySelector('base')?.getAttribute('href') ?? './';
      const baseUrl = new URL(base, new URL(page, `https://${host}/`));
      const icon = new URL(document.querySelector('link[rel="icon"]').href, baseUrl);
      assert.equal(icon.origin, `https://${host}`, page);
      assert.equal(icon.pathname, directory === parisGo ? '/assets/favicon.png' : '/parisdle-favicon.png', page);
      await access(join(directory, icon.pathname));
      if (directory === parisGo && page !== '404.html') {
        checkPreview(document, 'Paris GO', appUrl + 'assets/paris-go-partage.jpg');
      }
      assert.equal(scripts.length, 1, page);
      assert.equal(scripts[0].getAttribute('data-website-id'), websiteId, page);
      assert.equal(scripts[0].getAttribute('data-domains'), host, page);
      assert.equal(scripts[0].getAttribute('data-do-not-track'), 'true', page);
      // Le code d’un salon privé se trouve après le « # » : il ne doit pas entrer dans les statistiques.
      assert.equal(scripts[0].getAttribute('data-exclude-hash'), 'true', page);
      assert.ok((await readFile(join(directory, page), 'utf8')).includes('<script type="module" src="/assets/clicks.mjs"></script>'), page);
    }
  }
  assert.ok(game.includes(`<link rel="canonical" href="${gameUrl}">`));
  assert.ok(game.includes(`href="${appUrl}confidentialite/"`));
  for (const [html, directory, url, currentPage] of [
    [home, parisGo, appUrl, 'Paris GO'],
    [game, parisdle, gameUrl, 'Parisdle'],
  ]) {
    const { document } = parseHTML(html);
    const header = document.querySelector('.project-header');
    const links = header.querySelectorAll('.project-nav a');
    assert.equal(header.querySelectorAll('a').length, 2);
    for (const [link, name, target, symbol] of [
      [links[0], 'Paris GO', appUrl, 'paris-go'],
      [links[1], 'Parisdle', gameUrl, 'parisdle'],
    ]) {
      const logo = link.querySelector('img');
      const active = name === currentPage;
      const asset = `assets/${symbol}${active ? '' : '-nuit'}.svg`;
      assert.equal(new URL(link.getAttribute('href'), url).href, target);
      assert.equal(link.getAttribute('aria-current'), active ? 'page' : null);
      assert.equal(logo.alt, name);
      assert.equal(new URL(logo.getAttribute('src'), url).href, new URL(asset, url).href);
      await access(join(directory, asset));
    }
    const footerLogo = document.querySelector('.footer .brand img');
    assert.equal(footerLogo.alt, 'Paris GO');
    assert.equal(new URL(footerLogo.getAttribute('src'), url).href, new URL('assets/paris-go.svg', url).href);
    await access(join(directory, 'assets/project-header.css'));
  }
  const routes = ['', 'today/', 'history/', 'regles/', 'salon/'];
  const documents = await Promise.all(routes.map(async (route) =>
    parseHTML(await readFile(join(parisdle, route, 'index.html'), 'utf8')).document));
  const titles = new Set();
  const descriptions = new Set();
  for (const [index, document] of documents.entries()) {
    const route = routes[index];
    const expectedCanonical = route === 'today/' ? gameUrl : gameUrl + route;
    assert.equal(document.querySelector('link[rel="canonical"]').href, expectedCanonical);
    assert.equal(document.querySelector('meta[property="og:url"]').content, gameUrl + route);
    assert.equal(document.querySelector('meta[name="robots"]').content, 'max-image-preview:large');
    checkPreview(document, 'Parisdle', gameUrl + 'parisdle-partage.jpg?v=diapo');
    assert.equal(document.querySelector('meta[property="og:title"]').content, document.title);
    assert.doesNotMatch(document.head.textContent, /[\u2013\u2014]/u, route);
    for (const meta of document.querySelectorAll('meta[content]')) {
      assert.doesNotMatch(meta.content, /[\u2013\u2014]/u, route);
    }
    titles.add(document.title);
    descriptions.add(document.querySelector('meta[name="description"]').content);
    const base = document.querySelector('base')?.getAttribute('href') ?? './';
    const icon = document.querySelector('link[rel="apple-touch-icon"]').href;
    assert.equal(new URL(icon, new URL(base, gameUrl + route)).href, gameUrl + 'parisdle-favicon.png?v=viseur');
  }
  assert.equal(titles.size, routes.length);
  assert.equal(descriptions.size, routes.length);
  const [lobby, today, history, rules, room] = documents;
  const verificationSelector = 'meta[name="google-site-verification"]';
  assert.ok(lobby.querySelector(verificationSelector)?.content);
  for (const otherPage of [today, history, rules, room]) {
    assert.equal(otherPage.querySelector(verificationSelector), null);
  }
  const [website, gameSchema] = JSON.parse(lobby.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  assert.equal(website['@type'], 'WebSite');
  assert.equal(website.url, gameUrl);
  assert.equal(website.name, 'Parisdle');
  assert.equal(website.alternateName, new URL(gameUrl).hostname);
  assert.equal(gameSchema['@type'], 'VideoGame');
  assert.equal(gameSchema.image, lobby.querySelector('meta[property="og:image"]').content);
  assert.equal(gameSchema.description, lobby.querySelector('meta[name="description"]').content);
  assert.equal(gameSchema.description, lobby.querySelector('meta[property="og:description"]').content);
  assert.equal(gameSchema.description, lobby.querySelector('.load-intro').textContent);
  assert.equal(gameSchema.gamePlatform, 'Navigateur web');
  assert.equal(gameSchema.offers.price, 0);
  assert.ok(lobby.querySelector('.load-state a[href="regles/"]'));
  assert.ok(lobby.querySelector('a[href="salon/"]'));
  assert.ok(room.querySelector(`a[href^="${appUrl}confidentialite/"]`));
  assert.ok(history.querySelector('a[href="../regles/"]'));
  assert.ok(rules.querySelector('a[href="../history/"]'));
  assert.ok(rules.querySelector('main').textContent.includes('Bibliothèque historique de la Ville de Paris'));
  assert.equal(today.querySelector('script[type="application/ld+json"]'), null);
  assert.equal(today.querySelector('base').getAttribute('href'), '../');
  assert.equal(today.querySelector('meta[name="twitter:title"]').content, today.title);
  assert.equal(today.querySelector('meta[name="twitter:description"]').content, today.querySelector('meta[name="description"]').content);
  await access(join(parisGo, 'assets/paris-go-partage.jpg'));
  await access(join(parisdle, 'parisdle-favicon.png'));
  await access(join(parisdle, 'parisdle-partage.jpg'));
  await access(join(parisdle, 'game.js'));
  await access(join(parisdle, 'history/history.mjs'));
  assert.ok((await readFile(join(parisdle, 'challenge-config.mjs'), 'utf8')).includes(`${apiOrigin}/api/challenges`));
  const sitemap = await readFile(join(parisdle, 'sitemap.xml'), 'utf8');
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]),
    [gameUrl, gameUrl + 'history/', gameUrl + 'regles/', gameUrl + 'salon/']);
  assert.ok((await readFile(join(parisdle, 'robots.txt'), 'utf8')).includes(`Sitemap: ${gameUrl}sitemap.xml`));
  assert.ok(!(await readFile(join(parisGo, 'sitemap.xml'), 'utf8')).includes(gameUrl));
  // llms.txt : chaque site résume ses propres pages, et tous les liens mènent à une page publiée.
  for (const [directory, title] of [[parisGo, 'Paris GO'], [parisdle, 'Parisdle']]) {
    const summary = await readFile(join(directory, 'llms.txt'), 'utf8');
    assert.ok(summary.startsWith(`# ${title}\n\n> `));
    assert.doesNotMatch(summary, /youplala\.github\.io/);
    for (const [, url] of summary.matchAll(/\]\((https:\/\/paris[^)]+)\)/g)) {
      const root = url.startsWith(gameUrl) ? parisdle : parisGo;
      await access(join(root, new URL(url).pathname, 'index.html'));
    }
  }
});
