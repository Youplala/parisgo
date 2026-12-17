import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function buildTodayPage(site) {
  const game = await readFile(join(site, 'play/index.html'), 'utf8');
  const title = 'Le défi du jour de Parisdle';
  const description = 'Jouez au défi du jour de Parisdle : cinq photos de Paris en 1970 à placer sur la carte, les mêmes pour tout le monde.';
  // Le défi démarre directement sur cette URL, avec le même document que l’accueil.
  const today = game
    .replace('<head>', '<head>\n  <base href="../">')
    .replace(/<title>[^<]+<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]+/g, `$1${title}`)
    .replace(/(<meta (?:name="(?:twitter:)?description"|property="og:description") content=")[^"]+/g, `$1${description}`)
    .replace(/(<meta property="og:url" content="[^"]+)"/, '$1today/"')
    .replace(/(<p class="load-intro">)[^<]+/, `$1${description}`)
    .replace(/\n  <script type="application\/ld\+json">[\s\S]*?<\/script>/, '');
  const directory = join(site, 'play/today');
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'index.html'), today);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildTodayPage(fileURLToPath(new URL('../public/', import.meta.url)));
}
