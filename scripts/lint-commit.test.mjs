import assert from 'node:assert/strict';
import test from 'node:test';

import { checkBranch, checkMessage, checkTitle, cleanMessage } from './lint-commit.mjs';

test('accepte les en-têtes Conventional Commits du dépôt', () => {
  for (const message of [
    'feat(map): afficher la grille de 1970',
    'fix: corriger le retour du dépôt',
    'build(deps)!: passer à Expo SDK 59',
    'chore: release 1.1.0',
    "chore(data): refresh snapshot for 2026-12-01\n\nAutomated daily refresh.",
    'Merge pull request #12 from Youplala/feat/carte',
    'Revert "feat(map): afficher la grille de 1970"',
  ]) assert.deepEqual(checkMessage(message), [], message);
});

test('refuse un en-tête hors convention ou trop long', () => {
  assert.equal(checkMessage('Ajoute la carte').length, 1);
  assert.equal(checkMessage('feature(map): carte').length, 1);
  assert.equal(checkMessage('feat(Map): carte').length, 1);
  assert.equal(checkMessage(`feat: ${'x'.repeat(100)}`).length, 1);
  assert.equal(checkMessage('feat: carte\ncorps collé').length, 1);
});

test('refuse toute mention d’assistant de code ou attribution automatique', () => {
  assert.ok(checkMessage('feat: carte\n\nCo-Authored-By: Claude <noreply@anthropic.com>').length > 0);
  assert.ok(checkMessage('fix: dépôt\n\nGenerated with an assistant').length > 0);
  assert.ok(checkMessage('docs: notes de session Codex').length > 0);
  assert.ok(checkTitle('feat: proposé par ChatGPT').length > 0);
});

test('ignore les commentaires que Git ajoute au message', () => {
  const raw = 'fix: carte\n\n# Please enter the commit message\n# ------------------------ >8 ------------------------\ndiff --git a b';
  assert.equal(cleanMessage(raw), 'fix: carte');
  assert.deepEqual(checkMessage(raw), []);
});

test('impose type/sujet aux branches, sauf automatisations', () => {
  for (const name of ['feat/import-gps', 'fix/depot-retour', 'docs/readme', 'main', 'dependabot/npm_and_yarn/expo-58.1.1', 'release-please--branches--main--components--parisgo']) {
    assert.deepEqual(checkBranch(name), [], name);
  }
  for (const name of ['import-gps', 'Feat/import', 'feat/Import_GPS', 'claude/ios27-uiscene', 'feat/codex-review', 'Youplala/parisgo-gps']) {
    assert.ok(checkBranch(name).length > 0, name);
  }
});
