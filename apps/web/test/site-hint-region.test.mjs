import assert from 'node:assert/strict';
import test from 'node:test';
import { hintBandAt, hintBounds, normalizeHintRegion } from '../public/play/hint-region.mjs';

test('a band spans the full perpendicular dimension and stays within the photo', () => {
  for (const [point, offset] of [[0, 0], [50, 42], [100, 84]]) {
    const vertical = hintBandAt('x', point);
    const horizontal = hintBandAt('y', point);
    assert.deepEqual(normalizeHintRegion(vertical), vertical);
    assert.deepEqual(normalizeHintRegion(horizontal), horizontal);
    assert.deepEqual(hintBounds(vertical), { x: offset, y: 0, w: 16, h: 100 });
    assert.deepEqual(hintBounds(horizontal), { x: 0, y: offset, w: 100, h: 16 });
  }
  assert.equal(normalizeHintRegion({ type: 'band', x: 10, y: 20 }), null);
});
