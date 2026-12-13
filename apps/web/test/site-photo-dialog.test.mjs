import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const dialogSource = source.slice(
  source.indexOf("  const stage = $('stage');\n  const photoViewport"),
  source.indexOf("  photoViewport.addEventListener('keydown'"),
);

test('opening and dismissing the photo dialog reuses the loaded photo and restores focus', () => {
  const { document, window } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const stage = $('stage');
  const photo = $('photo');
  const timer = $('hud-timer-wrap');
  const dialog = $('photo-dialog');
  const enlarge = $('photo-enlarge');
  const close = $('photo-close');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  let focused;
  enlarge.focus = () => { focused = enlarge; };
  close.focus = () => { focused = close; };
  let layoutCount = 0;
  runInNewContext(dialogSource, {
    $, hideZoomTip() {}, resetZoom() {}, layoutPhotoOverlays() { layoutCount += 1; },
  });

  enlarge.removeAttribute('disabled');
  enlarge.click();
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('#photo'), photo);
  assert.equal(dialog.querySelector('#hud-timer-wrap'), timer);
  assert.equal(focused, close);
  assert.equal(layoutCount, 1);

  const cancel = new window.Event('cancel', { cancelable: true });
  dialog.dispatchEvent(cancel);
  assert.equal(cancel.defaultPrevented, true);
  assert.equal(dialog.open, false);
  assert.equal(stage.nextElementSibling, $('dock'));
  assert.equal(stage.querySelector('#photo'), photo);
  assert.equal(timer.nextElementSibling, $('hud-score-wrap'));
  assert.equal(focused, enlarge);
  assert.equal(layoutCount, 2);
});
