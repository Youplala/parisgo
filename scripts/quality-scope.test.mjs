import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./quality-scope.sh', import.meta.url));

test('quality selects the web checks only for web-only diffs in a SHA-256 repository', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'parisgo-quality-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const check = (base) => execFileSync('bash', [script, base], { cwd, encoding: 'utf8' }).trim();
  const commit = (...paths) => {
    for (const path of paths) {
      const file = join(cwd, path);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'fixture\n');
    }
    git('add', '--all');
    git('-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture');
    return git('rev-parse', 'HEAD');
  };

  git('init', '-q', '--object-format=sha256');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.test');
  const base = commit('README.md');
  const web = commit('apps/web/public/index.html', 'apps/web/public/play/game.js',
    '.agents/skills/site-parisdle/SKILL.md', '.github/workflows/pages.yml');
  assert.equal(check(base), 'web');

  const mobile = commit('apps/mobile/src/app.tsx');
  assert.equal(check(web), 'full');
  assert.equal(check(base), 'full');

  const shared = commit('packages/data/src/contributor-name.ts');
  assert.equal(check(mobile), 'full');
  commit('package-lock.json');
  assert.equal(check(shared), 'full');
  assert.equal(check('0'.repeat(64)), 'full');
});
