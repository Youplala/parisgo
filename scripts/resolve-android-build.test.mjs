import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveAndroidBuild } from './resolve-android-build.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const app = JSON.parse(read('apps/mobile/app.json')).expo;
const eas = JSON.parse(read('apps/mobile/eas.json'));
const workflow = read('.github/workflows/release.yml');
const build = {
  id: '11111111-2222-4333-8444-555555555555',
  app: { id: app.extra.eas.projectId },
  appIdentifier: app.android.package,
  platform: 'ANDROID',
  status: 'FINISHED',
  distribution: 'STORE',
  buildProfile: 'production',
};

test('seul le profil de développement active le client natif Expo', () => {
  const pkg = JSON.parse(read('apps/mobile/package.json'));
  assert.ok(pkg.dependencies['expo-dev-client']);
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.production.developmentClient, false);
  assert.equal(eas.build.production.distribution, 'store');
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
  assert.equal(eas.build.production.ios.simulator, false);
  assert.equal(eas.build.production.autoIncrement, true);
  assert.doesNotMatch(workflow, /EAS_BUILD_NO_EXPO_GO_WARNING/);
});

test('la compilation attend le bundle de production sans programmer son envoi', () => {
  const commit = 'a'.repeat(64);
  const id = resolveAndroidBuild({ commit, existingId: '' }, (args) => {
    assert.deepEqual(args, [
      'build', '--platform', 'android', '--profile', 'production', '--non-interactive',
      '--message', `Paris GO ${commit}`, '--wait', '--json',
    ]);
    return [build];
  });
  assert.equal(id, build.id);
  for (const result of [[], [build, build], [{ ...build, status: 'ERRORED' }]]) {
    assert.throws(() => resolveAndroidBuild({ commit }, () => result), /Un seul build/);
  }
});

test('une reprise consulte uniquement le build demandé, sans nouvelle compilation', () => {
  const id = resolveAndroidBuild({ existingId: build.id }, (args) => {
    assert.deepEqual(args, ['build:view', build.id, '--json']);
    return build;
  });
  assert.equal(id, build.id);
  assert.throws(() => resolveAndroidBuild({ existingId: '--latest' }, assert.fail), /invalide/);
  for (const change of [
    { id: '11111111-2222-4333-8444-666666666666' }, { app: { id: 'autre' } },
    { appIdentifier: 'autre' }, { platform: 'IOS' }, { status: 'IN_PROGRESS' },
    { distribution: 'INTERNAL' }, { buildProfile: 'preview' },
  ]) {
    assert.throws(() => resolveAndroidBuild({ existingId: build.id }, () => ({ ...build, ...change })), /Un seul build/);
  }
});

test('la livraison Android reste facultative, liée au build et limitée au brouillon interne', () => {
  assert.match(workflow, /environment: store/);
  assert.match(workflow, /inputs.android_build_id != '' && \(inputs.platform != 'android' \|\| !inputs.submit\)/);
  assert.match(workflow, /if: matrix.platform == 'android' && \(github.event_name == 'push' \|\| inputs.submit\)/);
  assert.match(workflow, /BUILD_ID: \$\{\{ steps.android.outputs.id \}\}/);
  assert.match(workflow, /eas submit --platform android --profile production --id "\$BUILD_ID" --non-interactive --wait/);
  assert.doesNotMatch(workflow, /--latest/);
  assert.equal(eas.submit.production.android.track, 'internal');
  assert.equal(eas.submit.production.android.releaseStatus, 'draft');
});
