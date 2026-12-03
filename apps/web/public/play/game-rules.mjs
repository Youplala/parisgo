export const ROUNDS = 5;

export function arrondissementNumber(place) {
  const match = /\b75(\d{3})\b/.exec(place || '');
  if (!match) return null;
  const number = Number(match[1]);
  if (number === 116) return 16;
  return number >= 1 && number <= 20 ? number : null;
}

export function shuffle(list) {
  const shuffled = list.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
const EPOCH = '2026-11-24';
const DAY = 86_400_000;
const parisFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
const parisOffset = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' });

export function parisDate(offsetDays = 0, now = Date.now()) {
  const parts = Object.fromEntries(parisFormatter.formatToParts(now).map(({ type, value }) => [type, value]));
  return new Date(Date.parse(`${parts.year}-${parts.month}-${parts.day}`) + offsetDays * DAY).toISOString().slice(0, 10);
}

export function dayNumber(date) {
  return (Date.parse(date) - Date.parse(EPOCH)) / DAY + 1;
}

export function dailyDate(edition) {
  return new Date(Date.parse(EPOCH) + (edition - 1) * DAY).toISOString().slice(0, 10);
}

export function isDailyDate(date, today = parisDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < EPOCH || date > today || !Number.isFinite(Date.parse(date))) return false;
  return new Date(date).toISOString().startsWith(date);
}

export function parisMidnight(now = Date.now()) {
  const tomorrow = parisDate(1, now);
  // Paris changes its UTC offset after midnight, never at midnight.
  const offset = parisOffset.formatToParts(Date.parse(tomorrow) - 3 * 3_600_000)
    .find(({ type }) => type === 'timeZoneName').value.slice(-6);
  return Date.parse(tomorrow + 'T00:00:00' + offset);
}

export function distanceMetres(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function spread(ordered, count, minSpread) {
  const picked = [];
  for (const photo of ordered) {
    if (picked.every((other) => distanceMetres(photo, other) >= minSpread)) picked.push(photo);
    if (picked.length === count) break;
  }
  return picked;
}
