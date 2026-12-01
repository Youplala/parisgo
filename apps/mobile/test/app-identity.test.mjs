import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('les builds ciblent les identifiants des fiches Play et App Store', async () => {
  const { expo } = JSON.parse(await readFile(new URL('../app.json', import.meta.url), 'utf8'));

  assert.equal(expo.android.package, 'fr.youplala.parisgo');
  assert.equal(expo.ios.bundleIdentifier, 'fr.youplala.repriseparis');
});
