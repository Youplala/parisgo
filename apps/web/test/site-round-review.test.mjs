import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const functions = [
  ['function setRoundReview(', 'function setState('],
  ['function renderHud(', '// ---------- Chrono'],
  ['function browseRound(', 'function photoTitle('],
].map(([start, end]) => source.slice(source.indexOf(start), source.indexOf(end)));

function reviewGame(state) {
  const { document } = parseHTML(html);
  document.body.dataset.state = state;
  const $ = (id) => document.getElementById(id);
  const progressButtons = [...$('progress-marks').querySelectorAll('button')];
  const game = {
    index: 2, rounds: [{ pts: 100 }, { pts: 200 }], guess: { lat: 48.85, lon: 2.35 },
    settings: { modes: { nolabels: true } }, deadline: 12000,
  };
  if (state === 'reveal') game.rounds.push({ pts: 300 });
  const calls = [];
  const center = { lat: 48.86, lng: 2.38 };
  const map = {
    getCenter: () => center, getZoom: () => 14, getBearing: () => 0, getPitch: () => 0, getPadding: () => ({}),
    stop() {}, resize() {}, jumpTo: (camera) => calls.push(['camera', camera.center, camera.zoom]),
  };
  const { browseRound, next } = runInNewContext(functions.join('\n') + '\nrenderHud(); ({ browseRound, next })', {
    $, document, map, game, progressButtons, reviewIndex: null, reviewCamera: null, heldBounds: null, ROUNDS: 5,
    window: { scrollTo() {} }, setLabelsHidden: (hidden) => calls.push(['labels', hidden]),
    showRoundResult: (index) => calls.push(['result', index]), total: () => game.rounds.reduce((sum, round) => sum + round.pts, 0),
    fmtInt: new Intl.NumberFormat('fr-FR'), tier: () => 1, setContestGrid() {}, roundIsMission: () => false, clearMap() {},
    mountMap: (slot) => calls.push(['mount', slot]), showGuess: () => calls.push(['guess', game.guess]),
    startRound: () => calls.push(['start', game.index]),
  });
  return { browseRound, next, game, document, calls, progressButtons, center };
}

test('completed rounds can be revisited without changing the open round or its clock', () => {
  const { browseRound, next, game, document, calls, progressButtons, center } = reviewGame('guess');
  assert.deepEqual(progressButtons.map((button) => button.disabled), [false, false, true, true, true]);
  browseRound(4);
  assert.deepEqual(calls, []);
  browseRound(0);
  assert.equal(document.body.hasAttribute('data-round-review'), true);
  assert.equal(document.body.dataset.state, 'guess');
  assert.deepEqual(calls, [['result', 0]]);

  next();
  assert.equal(document.body.hasAttribute('data-round-review'), false);
  assert.equal(game.index, 2);
  assert.equal(game.deadline, 12000);
  assert.deepEqual(calls.slice(1), [['mount', 'slot-dock'], ['labels', true], ['guess', game.guess], ['camera', center, 14]]);
});

test('returning from a previous result to the latest result takes one action before advancing', () => {
  const { browseRound, next, game, calls } = reviewGame('reveal');
  browseRound(1);
  next();
  assert.equal(game.index, 2);
  assert.deepEqual(calls, [['result', 1], ['result', 2]]);
  next();
  assert.deepEqual(calls.at(-1), ['start', 3]);
});
