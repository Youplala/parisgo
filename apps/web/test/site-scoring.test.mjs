import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_POINTS, pointsFor } from '../public/play/scoring.mjs';

test('guesses within 100 metres receive the full 5000 points', () => {
  assert.equal(MAX_POINTS, 5000);
  for (const distance of [0, 25, 50, 99, 100]) {
    assert.equal(pointsFor(distance), MAX_POINTS, `${distance} m`);
  }
});

test('nearby neighbourhood guesses retain more points with a gentler falloff', () => {
  for (const [distance, expected] of [[500, 4376], [1000, 3704], [3000, 1902]]) {
    assert.equal(pointsFor(distance), expected, `${distance} m`);
  }
});

test('missing guesses still receive no points', () => {
  assert.equal(pointsFor(null), 0);
  assert.equal(pointsFor(undefined), 0);
});

test('scores decrease beyond 100 metres and stay bounded integers', () => {
  assert.ok(pointsFor(101) < MAX_POINTS);
  let previous = MAX_POINTS;
  for (const distance of [101, 500, 1000, 3000, 10000, 100000, 20000000]) {
    const points = pointsFor(distance);
    assert.ok(Number.isInteger(points));
    assert.ok(points >= 0 && points <= previous, `${distance} m`);
    previous = points;
  }
  assert.equal(pointsFor(20000000), 0);
});
