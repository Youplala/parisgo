const RECT_WIDTH = 38;
const RECT_HEIGHT = 42;
const BAND_SIZE = 16;
const clamp = (value, max) => Math.min(max, Math.max(0, value));
const isOffset = (value, size) => Number.isInteger(value) && value >= 0 && value <= 100 - size;

export function normalizeHintRegion(region) {
  if (region?.type === 'band') {
    if (region.y === undefined && isOffset(region.x, BAND_SIZE)) return { type: 'band', x: region.x };
    if (region.x === undefined && isOffset(region.y, BAND_SIZE)) return { type: 'band', y: region.y };
    return null;
  }
  if (region?.type !== undefined || !isOffset(region?.x, RECT_WIDTH) || !isOffset(region?.y, RECT_HEIGHT)) return null;
  return { x: region.x, y: region.y };
}

export function hintBandAt(axis, position) {
  return { type: 'band', [axis]: clamp(Math.round(position - BAND_SIZE / 2), 100 - BAND_SIZE) };
}

export function hintBounds(region, stripX) {
  if (region?.type === 'band') {
    return region.x === undefined
      ? { x: 0, y: region.y, w: 100, h: BAND_SIZE }
      : { x: region.x, y: 0, w: BAND_SIZE, h: 100 };
  }
  return region
    ? { x: region.x, y: region.y, w: RECT_WIDTH, h: RECT_HEIGHT }
    : { x: clamp(stripX, 100 - RECT_WIDTH), y: 0, w: RECT_WIDTH, h: 100 };
}
