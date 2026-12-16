import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const { expo } = JSON.parse(readFileSync(new URL('../apps/mobile/app.json', import.meta.url)));
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

// EAS retourne un tableau pour build et un objet pour build:view. Ne jamais journaliser
// la réponse complète, qui contient notamment des liens de téléchargement temporaires.
export function resolveAndroidBuild({ existingId, commit }, runEas) {
  if (existingId && !uuid.test(existingId)) throw new Error('Identifiant de build EAS invalide.');
  const result = existingId
    ? runEas(['build:view', existingId, '--json'])
    : runEas([
        'build', '--platform', 'android', '--profile', 'production', '--non-interactive',
        '--message', `Paris GO ${commit}`, '--wait', '--json',
      ]);
  const [build, ...others] = existingId ? [result] : result;
  if (
    others.length || !uuid.test(build?.id) || (existingId && build.id !== existingId) ||
    build.app?.id !== expo.extra.eas.projectId || build.appIdentifier !== expo.android.package ||
    build.platform !== 'ANDROID' || build.status !== 'FINISHED' ||
    build.distribution !== 'STORE' || build.buildProfile !== 'production'
  ) {
    throw new Error('Un seul build Android de production terminé pour Paris GO est attendu.');
  }
  return build.id;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = resolveAndroidBuild({
    existingId: process.env.ANDROID_BUILD_ID,
    commit: process.env.PARISGO_SOURCE_COMMIT,
  }, (args) => JSON.parse(execFileSync('eas', args, { stdio: ['ignore', 'pipe', 'inherit'] })));
  appendFileSync(process.env.GITHUB_OUTPUT, `id=${id}\n`);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Build Android pour Google Play — \`${id}\`\n`);
}
