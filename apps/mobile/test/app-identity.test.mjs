import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('les builds conservent le nom Paris GO et les identifiants Play et App Store', async () => {
  const { expo } = JSON.parse(await readFile(new URL('../app.json', import.meta.url), 'utf8'));

  assert.equal(expo.name, 'Paris GO');
  assert.equal(expo.android.package, 'fr.youplala.parisgo');
  assert.equal(expo.ios.bundleIdentifier, 'fr.youplala.repriseparis');
});

test('l’écran de lancement reprend le fond de l’icône', async () => {
  const { expo } = JSON.parse(await readFile(new URL('../app.json', import.meta.url), 'utf8'));
  const [, splash] = expo.plugins.find(([name]) => name === 'expo-splash-screen');

  assert.equal(splash.backgroundColor, expo.android.adaptiveIcon.backgroundColor);
});
