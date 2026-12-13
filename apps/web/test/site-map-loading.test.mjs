import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/play/game.js', import.meta.url), 'utf8');
const mapLoading = source.slice(source.indexOf('  let mapReady = false;'), source.indexOf("  $('map-retry').addEventListener"));

test('the map can become usable when its tiles arrive after the initial timeout', () => {
  const events = new Map();
  const status = { hidden: true };
  const timeouts = new Map();
  let actionEnabled;
  runInNewContext(mapLoading, {
    $: (id) => id === 'map-status' ? status : { appendChild() {} },
    map: { on: (event, handler) => events.set(event, handler) },
    styleReady: true,
    document: { body: { dataset: { state: 'guess' } } },
    setTimeout: (callback, delay) => { timeouts.set(delay, callback); return delay; },
    clearTimeout: (delay) => timeouts.delete(delay),
    setAction: (_label, enabled) => { actionEnabled = enabled; },
    updateAction: () => { actionEnabled = true; },
    startTimer() {},
  });

  timeouts.get(12000)();
  assert.equal(actionEnabled, false);
  assert.equal(status.hidden, false);
  events.get('idle')();
  assert.equal(status.hidden, true);
  assert.equal(actionEnabled, true);
});
