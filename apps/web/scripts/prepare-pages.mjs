import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTodayPage } from './build-today.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const privateFiles = new Set(['play/photos.json', 'play/daily.mjs', 'play/daily-pool.mjs']);

export function apiEndpoint(value) {
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PARISDLE_API_ORIGIN doit être une origine HTTPS.');
  }
  return url.origin + '/api/challenges';
}

export async function preparePages(source, target, apiOrigin = '') {
  const api = apiEndpoint(apiOrigin);
  await rm(target, { recursive: true, force: true });
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true, filter: (file) => {
    const path = relative(source, file).split(sep).join('/');
    return path !== 'play/today/index.html' && (!api || !privateFiles.has(path));
  } });
  const landingPath = join(target, 'index.html');
  const landing = await readFile(landingPath, 'utf8');
  await writeFile(landingPath, landing.replaceAll('href="play/"', 'href="https://parisdle.eliebrosset.com/"'));
  await buildTodayPage(target);
  if (api) {
    await writeFile(join(target, 'play/challenge-config.mjs'),
      `export const verifiedChallenges = true;\nexport const challengeApi = ${JSON.stringify(api)};\n`);
  }
}

export async function checkApiOrigin(api, origin) {
  const response = await fetch(api + '/lobby', {
    headers: { Origin: origin }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  if (!response.ok || response.headers.get('Access-Control-Allow-Origin') !== origin || !(await response.json()).pair) {
    throw new Error(`L’API de Parisdle doit répondre depuis ${origin} avant la publication.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const apiOrigin = process.env.PARISDLE_API_ORIGIN;
  const api = apiEndpoint(apiOrigin);
  if (api && process.env.GITHUB_ACTIONS === 'true') await checkApiOrigin(api, 'https://youplala.github.io');
  await preparePages(join(root, 'public'), join(root, 'dist/pages'), apiOrigin);
}
