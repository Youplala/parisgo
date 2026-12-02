const WIDTH = 38;
const HEIGHT = 42;
const clamp = (value, max) => Math.min(max, Math.max(0, value));

export function isHintRegion(region) {
  return !!region && Number.isInteger(region.x) && region.x >= 0 && region.x <= 100 - WIDTH
    && Number.isInteger(region.y) && region.y >= 0 && region.y <= 100 - HEIGHT;
}

export function hintRegionAt(x, y) {
  return {
    x: clamp(Math.round(x - WIDTH / 2), 100 - WIDTH),
    y: clamp(Math.round(y - HEIGHT / 2), 100 - HEIGHT),
  };
}

export function hintBounds(region, stripX) {
  return region
    ? { x: region.x, y: region.y, w: WIDTH, h: HEIGHT }
    : { x: clamp(stripX, 100 - WIDTH), y: 0, w: WIDTH, h: 100 };
}
