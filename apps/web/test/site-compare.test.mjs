import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { bindCompare, wiggleCompare } from '../public/assets/compare.mjs';

function comparator(t) {
  const { document, window } = parseHTML('<div id="compare"><img><div class="after"><img></div><input type="range" value="50"></div>');
  const root = document.getElementById('compare');
  const range = root.querySelector('input');
  const hover = { matches: true };
  const originalMatchMedia = globalThis.matchMedia;
  globalThis.matchMedia = () => hover;
  t.after(() => { globalThis.matchMedia = originalMatchMedia; });
  root.getBoundingClientRect = () => ({ left: 100, top: 0, width: 200, height: 100 });
  Object.assign(root, { clientWidth: 200, clientHeight: 100, setPointerCapture() {} });
  const set = bindCompare(root, range);
  const move = (clientX, pointerType = 'mouse') => root.dispatchEvent(Object.assign(
    new window.Event('pointermove'), { clientX, pointerType },
  ));
  const send = (type, options = {}) => {
    const event = Object.assign(new window.Event(type, { cancelable: true }), {
      button: 0, pointerType: 'mouse', pointerId: 1, offsetX: 100, offsetY: 50, ...options,
    });
    root.dispatchEvent(event);
    return event;
  };
  const transform = () => root.style.getPropertyValue('--compare-transform');
  return { root, range, hover, set, move, window, send, transform };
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

test('wheel zoom keeps the pointed detail in place and dragging leaves the divider alone', (t) => {
  const { root, range, move, send, transform } = comparator(t);
  move(150);
  assert.equal(send('wheel', { deltaY: 100 }).defaultPrevented, false);
  assert.equal(send('wheel', { deltaY: -Math.log(2) / 0.0025, offsetX: 50 }).defaultPrevented, true);
  assert.equal(transform(), 'translate(-25%, -50%) scale(2)');
  send('pointerdown', { offsetX: 50 });
  send('pointermove', { offsetX: 100, offsetY: -70 });
  send('pointerup');
  assert.equal(transform(), 'translate(0%, -100%) scale(2)');
  assert.equal(range.value, '25');
  move(250);
  assert.equal(range.value, '75');
  send('dblclick');
  assert.equal(transform(), 'none');
  assert.equal(root.classList.contains('compare-zoomed'), false);
});

test('pinching zooms both photos without moving the divider, which still accepts touch', (t) => {
  const { range, send, transform } = comparator(t);
  const touch = (type, pointerId, offsetX) => send(type, { pointerType: 'touch', pointerId, offsetX });
  touch('pointerdown', 1, 50);
  touch('pointerdown', 2, 150);
  touch('pointermove', 2, 250);
  touch('pointerup', 2, 250);
  assert.equal(transform(), 'translate(-25%, -50%) scale(2)');
  touch('pointermove', 1, 100);
  touch('pointerup', 1, 100);
  assert.equal(transform(), 'translate(0%, -50%) scale(2)');
  assert.equal(range.value, '50');
  touch('pointerdown', 1, 100);
  touch('pointermove', 1, 160);
  touch('pointerup', 1, 160);
  assert.equal(range.value, '80');
  assert.equal(transform(), 'translate(0%, -50%) scale(2)');
});

test('tapping moves the divider, scrolling and unavailable comparisons leave it alone', (t) => {
  const { root, range, send } = comparator(t);
  const touch = { pointerType: 'touch', offsetX: 40 };
  send('pointerdown', touch);
  send('pointermove', { ...touch, offsetY: 80 });
  send('pointercancel', touch);
  assert.equal(range.value, '50');
  send('pointerdown', touch);
  send('pointerup', touch);
  assert.equal(range.value, '20');
  range.disabled = true;
  assert.equal(send('wheel', { deltaY: -150 }).defaultPrevented, false);
  range.disabled = false;
  range.hidden = true;
  send('dblclick');
  assert.equal(root.classList.contains('compare-zoomed'), false);
});

test('zoom controls stop at 6× and a new pair starts at the original scale', (t) => {
  const { root, window, transform } = comparator(t);
  const [out, reset, more] = root.querySelectorAll('button');
  for (let i = 0; i < 6; i++) more.click();
  assert.equal(more.disabled, true);
  assert.equal(reset.textContent, '6×');
  out.click();
  assert.equal(more.disabled, false);
  reset.click();
  assert.equal(transform(), 'none');
  more.click();
  assert.equal(reset.textContent, '1,6×');
  root.querySelector('img').dispatchEvent(new window.Event('load', { bubbles: true }));
  assert.equal(transform(), 'none');
});

test('keyboard shortcuts leave browser zoom and native range keys alone', (t) => {
  const { range, window, transform } = comparator(t);
  const press = (key, ctrlKey = false) => {
    const event = Object.assign(new window.Event('keydown', { cancelable: true }), { key, ctrlKey });
    range.dispatchEvent(event);
    return event.defaultPrevented;
  };
  assert.equal(press('+', true), false);
  assert.equal(press('ArrowRight'), false);
  assert.equal(press('+'), true);
  assert.match(transform(), /scale\(1\.6\)$/);
  assert.equal(press('0'), true);
  assert.equal(transform(), 'none');
});
