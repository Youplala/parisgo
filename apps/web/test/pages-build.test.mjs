import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { prepareCloudflarePages } from '../scripts/prepare-cloudflare-pages.mjs';
import { preparePages } from '../scripts/prepare-pages.mjs';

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
  const today = await readFile(join(target, 'play/today/index.html'), 'utf8');
  assert.match(today, /<base href="\.\.\/">/);
  assert.match(today, /<link rel="canonical" href="https:\/\/youplala\.github\.io\/parisgo\/play\/today\/">/);
  assert.match(today, /<script type="module" src="game\.js\?v=[^"]+">/);
  await access(join(target, 'play/history/index.html'));
  assert.match(await readFile(join(target, 'play/challenge-config.mjs'), 'utf8'), /https:\/\/parisdle\.example\.net\/api\/challenges/);
  await access(join(target, 'assets/data/vitrine.json'));
  await assert.rejects(preparePages(source, target, 'http://parisdle.example.net'), /HTTPS/);
});

test('the Cloudflare builds separate the two sites and keep the game catalog private', async (t) => {
  const source = fileURLToPath(new URL('../public/', import.meta.url));
  const tmp = await mkdtemp(join(tmpdir(), 'parisdle-cloudflare-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const gameUrl = 'https://parisdle.eliebrosset.com/';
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
  assert.ok(game.includes(`<link rel="canonical" href="${gameUrl}">`));
  assert.ok(game.includes(`href="${appUrl}confidentialite/"`));
  const today = await readFile(join(parisdle, 'today/index.html'), 'utf8');
  assert.ok(today.includes(`<link rel="canonical" href="${gameUrl}today/">`));
  assert.match(today, /<base href="\.\.\/">/);
  await access(join(parisdle, 'game.js'));
  await access(join(parisdle, 'history/history.mjs'));
  assert.ok((await readFile(join(parisdle, 'challenge-config.mjs'), 'utf8')).includes(`${apiOrigin}/api/challenges`));
  assert.ok((await readFile(join(parisdle, 'sitemap.xml'), 'utf8')).includes(`${gameUrl}today/`));
  assert.ok(!(await readFile(join(parisGo, 'sitemap.xml'), 'utf8')).includes(gameUrl));
});
