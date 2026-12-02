import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
// Exercise the actual photo listeners without loading the map or remote photographs.
const zoomSource = source.slice(source.indexOf('  const zoom ='), source.indexOf('  // ---------- Comparateur'));

function photoGesture({ nozoom = false, dockOpen = false } = {}) {
  const { document, window } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const viewport = $('photo-viewport');
  const wrap = $('photo-wrap');
  document.body.dataset.state = 'guess';
  $('stage').classList.add('loaded');
  Object.defineProperties(wrap, {
    clientWidth: { value: 800 }, clientHeight: { value: 600 },
    offsetLeft: { value: 0 }, offsetTop: { value: 0 },
  });
  viewport.getBoundingClientRect = () => ({ left: 0, top: 0 });
  viewport.setPointerCapture = () => {};
  runInNewContext(zoomSource, {
    $, document, window, reducedMotion: true, dockOpen, dockPinned: false, hintSelection: null,
    game: { settings: { modes: { nozoom } } },
    fmtKm: new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }),
    performance: { now: () => 0 },
  });
  const pointer = (type, options = {}) => {
    const event = new window.Event(type);
    Object.assign(event, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 400, clientY: 300 }, options);
    viewport.dispatchEvent(event);
  };
  const tap = (options) => { pointer('pointerdown', options); pointer('pointerup', options); };
  return { pointer, tap, level: () => $('zoom-level').textContent };
}

test('one click zooms and the next click reframes the photo', () => {
  const photo = photoGesture();
  photo.tap();
  assert.equal(photo.level(), '2,5×');
  photo.tap({ clientX: 500 });
  assert.equal(photo.level(), '1×');
});

test('secondary mouse buttons leave the photo zoom unchanged', () => {
  for (const button of [1, 2]) {
    const photo = photoGesture();
    photo.tap({ button });
    assert.equal(photo.level(), '1×');
  }
});

test('a drag returning to its start is still a drag, not a click to reframe', () => {
  const photo = photoGesture();
  photo.tap();
  photo.pointer('pointerdown');
  photo.pointer('pointermove', { clientX: 460 });
  photo.pointer('pointermove');
  photo.pointer('pointerup');
  assert.equal(photo.level(), '2,5×');
});

test('touch zoom respects the no-zoom mode and the tap that closes the map', () => {
  for (const settings of [{ nozoom: true }, { dockOpen: true }]) {
    const photo = photoGesture(settings);
    photo.tap({ pointerType: 'touch' });
    assert.equal(photo.level(), '1×');
  }
  const photo = photoGesture();
  photo.tap({ pointerType: 'touch' });
  assert.equal(photo.level(), '2,5×');
});

test('a pinch never becomes a click when the fingers lift', () => {
  const photo = photoGesture();
  photo.pointer('pointerdown', { pointerType: 'touch', clientX: 300 });
  photo.pointer('pointerdown', { pointerType: 'touch', pointerId: 2, clientX: 500 });
  photo.pointer('pointermove', { pointerType: 'touch', pointerId: 2, clientX: 600 });
  photo.pointer('pointerup', { pointerType: 'touch', pointerId: 2, clientX: 600 });
  photo.pointer('pointerup', { pointerType: 'touch', clientX: 300 });
  assert.equal(photo.level(), '1,5×');
});
