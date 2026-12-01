export const MAX_POINTS = 5000;

/** Le maximum dans un rayon de 25 m, puis une décroissance douce. */
export function pointsFor(distance) {
  if (distance == null) return 0;
  return Math.round(MAX_POINTS * Math.exp(-Math.max(0, distance - 25) / 1600));
}
