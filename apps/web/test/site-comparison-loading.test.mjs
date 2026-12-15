import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// Exercise the actual game function with controlled image events and deadlines.
const source = readFileSync(new URL('../public/play/game.js', import.meta.url), 'utf8');
const comparison = source.slice(source.indexOf('  function showComparison('), source.indexOf('  function openViewer('));
function fixture(backupUrl = () => '') {
  const classes = new Set();
  const status = { textContent: '' };
  const root = {
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
    },
    querySelector: () => status,
  };
  const image = () => ({ removeAttribute() { delete this.src; } });
  const elements = { before: image(), after: image(), range: {} };
  const timers = new Map();
  let sequence = 0;
  const context = vm.createContext({
    $: (id) => elements[id],
    setTimeout: (callback) => { timers.set(++sequence, callback); return sequence; },
    clearTimeout: (id) => timers.delete(id),
    imageUrl: (path) => path,
    photoWidth: () => 1400,
    backupUrl,
  });
  vm.runInContext(comparison, context);
  return {
    root, elements, classes, status, timers,
    start: (suffix = '', bounds) => context.showComparison(root, { before: 'before' + suffix, after: 'after' + suffix, place: 'Paris', bounds }, 'before', 'after', 'range'),
    expire: () => { for (const [id, callback] of [...timers]) { if (timers.has(id)) callback(); } },
    load: (key) => {
      const image = elements[key];
      image.complete = true;
      image.naturalWidth = 1400;
      image.onload?.();
    },
  };
}

test('comparison reveals successful late photos after the loading deadline', () => {
  const f = fixture();
  f.start();
  f.expire();
  assert.equal(f.elements.range.disabled, true);
  f.load('before');
  f.load('after');
  assert.equal(f.elements.before.hidden, false);
  assert.equal(f.elements.after.hidden, false);
  assert.equal(f.elements.range.disabled, false);
  assert.equal(f.classes.has('compare-failed'), false);
  assert.equal(f.classes.has('compare-loading'), false);
});

test('switching a loaded comparison hides both old photos while the replacements load', () => {
  const f = fixture();
  f.start();
  f.load('before');
  f.load('after');
  assert.equal(f.elements.before.hidden, false);
  assert.equal(f.elements.after.hidden, false);

  f.start('-new');
  assert.equal(f.classes.has('compare-loading'), true);
  assert.equal(f.elements.before.hidden, true);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.elements.range.disabled, true);

  f.load('before');
  assert.equal(f.classes.has('compare-loading'), true);
  assert.equal(f.elements.after.hidden, true);
  f.load('after');
  assert.equal(f.classes.has('compare-loading'), false);
  assert.equal(f.elements.range.disabled, false);
});

test('events from a previous comparison cannot settle its replacement', () => {
  const f = fixture();
  f.start();
  const staleLoad = [f.elements.before.onload, f.elements.after.onload];
  const staleTimeout = [...f.timers.values()];
  f.start('-new');
  staleLoad.forEach((callback) => callback());
  staleTimeout.forEach((callback) => callback());
  assert.equal(f.elements.range.disabled, true);
  assert.equal(f.elements.before.hidden, true);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(typeof f.elements.before.onload, 'function');
  assert.equal(f.classes.has('compare-loading'), true);
  f.load('before');
  f.load('after');
  assert.equal(f.elements.range.disabled, false);
});

test('opening a single archive clears both sides of the previous viewer and waits for one photo', () => {
  const f = fixture();
  f.start();
  f.load('before');
  f.load('after');
  f.start('-mission', [2.28, 48.82, 2.29, 48.824]);
  assert.equal(f.elements.before.hidden, true);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.elements.after.src, undefined);
  assert.equal(f.timers.size, 1);
  f.load('before');
  assert.equal(f.elements.before.hidden, false);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.classes.has('compare-loading'), false);
  assert.equal(f.elements.range.disabled, true);
});

test('one late photo recovers independently without enabling an incomplete comparison', () => {
  const f = fixture();
  f.start();
  f.expire();
  f.load('before');
  assert.equal(f.elements.before.hidden, false);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.elements.range.disabled, true);
  assert.equal(f.classes.has('compare-only-before'), true);
  f.load('after');
  assert.equal(f.elements.range.disabled, false);
  assert.equal(f.classes.has('compare-only-before'), false);
  assert.equal(f.status.textContent, '');
});

test('a timely photo remains visible while its slow partner times out and recovers', () => {
  const f = fixture();
  f.start();
  f.load('after');
  f.expire();
  assert.equal(f.elements.after.hidden, false);
  assert.equal(f.elements.before.hidden, true);
  assert.equal(f.classes.has('compare-only-after'), true);
  f.load('before');
  assert.equal(f.elements.range.disabled, false);
  assert.equal(f.classes.has('compare-only-after'), false);
});

test('real image errors retain the unavailable state and do not enable the slider', () => {
  const f = fixture();
  f.start();
  f.elements.before.onerror();
  f.elements.after.onerror();
  assert.equal(f.elements.before.hidden, true);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.classes.has('compare-failed'), true);
  assert.equal(f.elements.range.disabled, true);
  assert.equal(f.timers.size, 0);
});

test('a refused photo is asked once from the game server before being reported missing', () => {
  const f = fixture((photo, key) => '/backup/' + key);
  f.start();
  f.elements.before.onerror();
  f.elements.after.onerror();
  assert.equal(f.elements.before.src, '/backup/before');
  assert.equal(f.elements.after.src, '/backup/after');
  assert.equal(f.classes.has('compare-loading'), true);
  f.load('before');
  f.elements.after.onerror();
  assert.equal(f.elements.before.hidden, false);
  assert.equal(f.elements.after.hidden, true);
  assert.equal(f.classes.has('compare-only-before'), true);
});

test('duplicate terminal callbacks cannot count a single image twice', () => {
  const f = fixture();
  f.start();
  const callback = f.elements.before.onload;
  f.load('before');
  callback();
  assert.equal(f.elements.range.disabled, true);
  assert.equal(f.classes.has('compare-loading'), true);
  f.load('after');
  assert.equal(f.elements.range.disabled, false);
  assert.equal(f.timers.size, 0);
});
