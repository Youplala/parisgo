import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export async function buildTodayPage(site) {
  const game = await readFile(join(site, 'play/index.html'), 'utf8');
  const title = 'Partie du jour de Parisdle';
  const today = game
    .replace('<head>', '<head>\n  <base href="../">')
    .replace(/<title>[^<]+<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta property="og:title" content=")[^"]+/, `$1${title}`)
    .replaceAll('https://youplala.github.io/parisgo/play/"', 'https://youplala.github.io/parisgo/play/today/"');
  const directory = join(site, 'play/today');
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'index.html'), today);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await buildTodayPage(fileURLToPath(new URL('../public/', import.meta.url)));
}
