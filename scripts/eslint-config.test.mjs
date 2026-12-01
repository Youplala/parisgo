import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const lint = async (code, filePath) => (await eslint.lintText(code, { filePath }))[0];

test('le lint reconnaît les globales Jest et Node seulement dans leurs contextes', async () => {
  const jest = await lint("test('fixture', () => { expect(Buffer.from('a')).toBeDefined(); });", 'apps/mobile/test/lint-fixture.test.js');
  assert.equal(jest.errorCount, 0, JSON.stringify(jest.messages));
  const node = await lint("console.log(Buffer.from('a'));", 'packages/data/scripts/lint-fixture.mjs');
  assert.equal(node.errorCount, 0, JSON.stringify(node.messages));
  const commonjs = await lint('console.log(__dirname);', 'scripts/lint-fixture.cjs');
  assert.equal(commonjs.errorCount, 0, JSON.stringify(commonjs.messages));
  const esm = await lint('console.log(__dirname);', 'scripts/lint-fixture.mjs');
  assert.ok(esm.messages.some((message) => message.ruleId === 'no-undef'));
  const app = await lint("describe('fixture', () => { console.log(Buffer.from('a')); });", 'apps/mobile/src/lint-fixture.js');
  assert.ok(app.messages.some((message) => message.ruleId === 'no-undef' && message.message.includes('describe')));
  assert.ok(app.messages.some((message) => message.ruleId === 'no-undef' && message.message.includes('Buffer')));
});

test('le lint exclut les sorties générées, mais couvre l’app, le site, les données et les tests', async () => {
  for (const path of [
    'apps/mobile/.expo/cache/generated.js', 'apps/mobile/dist/generated.js', 'apps/mobile/web-build/generated.js',
    'apps/mobile/ios/generated.js', 'apps/mobile/android/generated.js', 'apps/web/public/play/vendor/maplibre-gl.js',
  ]) {
    assert.equal(await eslint.isPathIgnored(path), true, path);
  }
  for (const path of [
    'apps/mobile/src/screens/home/index.tsx', 'apps/mobile/test/official-prefill.test.mjs', 'apps/mobile/test/about.test.js',
    'apps/web/public/play/game.js', 'apps/web/scripts/build-game-data.mjs', 'packages/data/scripts/ingest-observatoire.mjs',
  ]) {
    assert.equal(await eslint.isPathIgnored(path), false, path);
  }
});

test('les règles des hooks restent actives sur le code applicatif', async () => {
  const app = await lint("import { useState } from 'react'; export function Probe({ active }) { if (active) useState(0); return null; }", 'apps/mobile/src/lint-fixture.jsx');
  assert.ok(app.messages.some((message) => message.ruleId === 'react-hooks/rules-of-hooks'));
});
