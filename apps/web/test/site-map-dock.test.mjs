import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const dockSource = source.slice(source.indexOf('  const DOCK_KEY'), source.indexOf('  new ResizeObserver(layoutPhotoOverlays)'));

function mapDock({ desktop = false } = {}) {
  const { document, window } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  let mapFocused = false;
  runInNewContext(dockSource, {
    $, document, clearTimeout, setTimeout, mapReady: false, hintSelection: null,
    map: { getCanvas: () => ({ focus: () => { mapFocused = true; } }) },
    matchMedia: (query) => ({ matches: query.startsWith('(min-width') ? desktop : true, addEventListener() {} }),
  });
  const dispatch = (id, type, properties) => {
    const event = new window.Event(type, { bubbles: true });
    $(id).dispatchEvent(Object.assign(event, properties));
  };
  return {
    document, dispatch, expanded: () => $('dock').classList.contains('open'), focused: () => mapFocused,
  };
}

test('a map appearing under the mouse stays small until the mouse moves', () => {
  const dock = mapDock();
  dock.document.body.dataset.state = 'guess';
  dock.dispatch('dock', 'pointerenter', { pointerType: 'mouse' });
  assert.equal(dock.expanded(), false);

  dock.dispatch('map-opener', 'pointermove', { pointerType: 'mouse', buttons: 0 });
  assert.equal(dock.expanded(), true);
});

test('the map still opens by tapping or activating its button with the keyboard', () => {
  for (const detail of [1, 0]) {
    const dock = mapDock();
    dock.document.body.dataset.state = 'guess';
    dock.dispatch('map-opener', 'pointermove', { pointerType: 'touch', buttons: 1 });
    assert.equal(dock.expanded(), false);

    dock.dispatch('map-opener', 'click', { detail });
    assert.equal(dock.expanded(), true);
    assert.equal(dock.focused(), detail === 0);
  }
});

test('the side-by-side map expands only when the player asks', () => {
  const dock = mapDock({ desktop: true });
  dock.document.body.dataset.state = 'guess';
  dock.dispatch('dock', 'pointermove', { pointerType: 'mouse', buttons: 0 });
  assert.equal(dock.expanded(), false);
  dock.dispatch('dock-expand', 'click');
  assert.equal(dock.expanded(), true);
  dock.dispatch('dock', 'pointerleave', { pointerType: 'mouse', buttons: 0 });
  assert.equal(dock.expanded(), true);
  dock.dispatch('dock-expand', 'click');
  assert.equal(dock.expanded(), false);
  assert.equal(dock.document.getElementById('dock-expand').getAttribute('aria-expanded'), 'false');
});
