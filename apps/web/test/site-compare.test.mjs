import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { bindCompare, wiggleCompare } from '../public/assets/compare.mjs';

function comparator(t) {
  const { document, window } = parseHTML('<div id="compare"><input type="range" value="50"></div>');
  const root = document.getElementById('compare');
  const range = root.querySelector('input');
  const hover = { matches: true };
  const originalMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => hover;
  t.after(() => { globalThis.matchMedia = originalMatchMedia; });
  root.getBoundingClientRect = () => ({ left: 100, width: 200 });
  const set = bindCompare(root, range);
  const move = (clientX, pointerType = 'mouse') => root.dispatchEvent(Object.assign(
    new window.Event('pointermove'), { clientX, pointerType },
  ));
  return { root, range, hover, set, move, window };
}

test('moving the mouse takes over the comparison from its introductory animation', (t) => {
  const { root, range, set, move } = comparator(t);
  let step;
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (callback) => { step = callback; };
  t.after(() => { globalThis.requestAnimationFrame = originalRequestAnimationFrame; });

  wiggleCompare(root, set, false);
  move(150);
  step(Number(root.dataset.animation) + 600);
  assert.equal(root.style.getPropertyValue('--split'), '25%');
  assert.equal(range.value, '25');
});

test('touch and unavailable comparisons stay idle while native input can move the slider', (t) => {
  const { root, range, hover, set, move, window } = comparator(t);
  set(50);
  move(150, 'touch');
  range.disabled = true;
  move(160);
  range.disabled = false;
  range.hidden = true;
  move(170);
  range.hidden = false;
  hover.matches = false;
  move(180);
  assert.equal(root.style.getPropertyValue('--split'), '50%');

  range.value = '60';
  range.dispatchEvent(new window.Event('input'));
  assert.equal(root.style.getPropertyValue('--split'), '60%');
});
