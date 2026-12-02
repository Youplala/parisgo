import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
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
