import { dailyPool } from './daily-pool.mjs';
import { ROUNDS, spread } from './game-rules.mjs';
export * from './game-rules.mjs';

function hash(text) {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  }
  return value >>> 0;
}

export function dailyIds(date) {
  const ordered = dailyPool.map(([id, lat, lon]) => ({ id, lat, lon, rank: hash(date + ':' + id) }))
    .sort((a, b) => a.rank - b.rank);
  const picks = spread(ordered, ROUNDS, 1200);
  return (picks.length === ROUNDS ? picks : ordered.slice(0, ROUNDS)).map(({ id }) => id);
}

export function dailyPhotos(date, catalog, savedIds = dailyIds(date)) {
  // Resolve only against the current catalog so a withdrawn photograph stays withdrawn.
  return savedIds.map((id) => catalog.get(id) ?? { id, unavailable: true });
}
