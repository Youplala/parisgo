import gameCatalog from '../public/play/photos.json';
import vitrine from '../public/assets/data/vitrine.json';
import { dailyIds } from '../public/play/daily.mjs';
import { arrondissementNumber, parisDate, ROUNDS, shuffle, spread } from '../public/play/game-rules.mjs';
import { freePhotos } from '../public/play/mission.mjs';

const all = gameCatalog.photos.map((photo) => ({ ...photo, arr: arrondissementNumber(photo.place) }));
const missions = gameCatalog.missions ?? [];
export const photos = new Map([...all, ...missions].map((photo) => [photo.id, photo]));
const filename = (photo) => photo.before.split('/').at(-1).toLowerCase();
const demos = new Set(vitrine.pairs.map(filename));
// Fichiers supprimés à la source : ces lieux ne sont plus tirés, mais les anciennes parties les retrouvent.
const missing = new Set(['26t', '194']);
const playable = all.filter((photo) => !demos.has(filename(photo)) && !missing.has(photo.id));
// Les versions déjà ouvertes de Parisdle ont encore besoin de la grille pour jouer la dernière manche.
const grid = gameCatalog.grid ?? [];
const arrCounts = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 0]));
for (const photo of playable) if (photo.arr) arrCounts[photo.arr]++;

export function lobby() {
  const pair = vitrine.pairs[Math.floor(Math.random() * vitrine.pairs.length)];
  return { pair, grid, arrCounts, authors: vitrine.metrics.contributors };
}

export function freeIds(settings, seen) {
  return freePhotos(playable, missions, settings, seen).map(({ id }) => id);
}

/** Les salons comparent des repères : leurs photos ont toutes un lieu exact et une vue d’aujourd’hui. */
export function roomIds(settings, seen) {
  return freePhotos(playable, [], settings, seen).map(({ id }) => id);
}

export async function serverDailyIds(db, date, cutover = parisDate()) {
  const select = db.prepare('SELECT photo_ids FROM daily_draws WHERE day = ?').bind(date);
  const saved = await select.first('photo_ids');
  if (saved) return JSON.parse(saved);
  // Les anciennes parties restent jouables sur leur tirage historique.
  if (date < cutover) return dailyIds(date);
  const ordered = shuffle(playable);
  const picked = spread(ordered, ROUNDS, 1200);
  const ids = (picked.length === ROUNDS ? picked : ordered.slice(0, ROUNDS)).map(({ id }) => id);
  await db.prepare('INSERT OR IGNORE INTO daily_draws (day, photo_ids) VALUES (?, ?)').bind(date, JSON.stringify(ids)).run();
  return JSON.parse(await select.first('photo_ids'));
}
