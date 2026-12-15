import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { nearestPointInSquare, squareCenter, squareContains, squareFeature } from '../public/play/mission.mjs';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end));

test('a 3000-point round earns green while a close guess keeps the bullseye', () => {
  const tier = runInNewContext(section('  function tier(', '  const EMOJI') + '\ntier');
  assert.equal(tier({ pts: 2999, d: 850 }), 3);
  assert.equal(tier({ pts: 3000, d: 840 }), 4);
  assert.equal(tier({ pts: 2900, d: 50 }), 5);
});

test('selecting a recap photo fits the guess and target and preserves that framing on resize', () => {
  const { document } = parseHTML(html);
  document.body.dataset.state = 'end';
  const $ = (id) => document.getElementById(id);
  const photo = { id: 'a', place: 'Paris', lat: 48.85, lon: 2.37, before: 'a.jpg' };
  const mission = { squareId: 'b', bounds: [2.35, 48.9, 2.354, 48.902], before: 'b.jpg' };
  const guess = { lat: 48.82, lon: 2.42 };
  const missionGuess = { lat: 48.901, lon: 2.351 };
  const fits = [];
  const markers = [];
  const zones = [];
  class Marker {
    setLngLat() { return this; }
    addTo() { return this; }
  }
  const { renderAtlas, fitAtlas, closestDistance } = runInNewContext([
    section('  function tier(', '  const EMOJI'),
    section('  function fillGoMenu(', '  // ---------- Fin'),
    section('  function closestDistance(', '  function renderEndInvite'),
    '({ renderAtlas, fitAtlas, closestDistance })',
  ].join('\n'), {
    $, document, markers, map: {}, maplibregl: { Marker }, Image: function () { return document.createElement('img'); },
    game: { photos: [photo, mission], rounds: [{ guess, pts: 100, d: 3200 }, { guess: missionGuess, pts: 5000, d: 0 }] },
    fitTo: (points, zoom, options) => fits.push({ points: Array.from(points, ({ lon, lat }) => [lon, lat]), zoom, duration: options.duration }),
    setTimeout: (callback) => callback(), matchMedia: () => ({ matches: false }),
    squareCenter, squareContains, squareFeature, nearestPointInSquare,
    loadThumbnail: (image, { before }) => { image.src = before; }, esc: String, formatDistance: String, fmtInt: new Intl.NumberFormat('fr-FR'),
    photoTitle: (entry) => entry.place ?? entry.squareId, setActiveSquares: (features) => zones.push(...features), setLines() {}, FICHE_URL: 'https://example.test/',
  });
  renderAtlas();
  assert.equal(closestDistance(), 3200, 'a correct area should not be reported as a 0 m guess');
  assert.equal(fits.at(-1).zoom, 15);
  assert.equal(markers.length, 1, 'only a known location gets a pin');
  assert.deepEqual(zones, [squareFeature(mission.bounds, 'answer')]);
  const [first, second] = $('end-rounds').querySelectorAll('button');
  first.click();
  assert.equal($('recap-go').querySelector('summary').textContent, 'Y aller');
  assert.deepEqual(fits.at(-1), { points: [[2.37, 48.85], [2.42, 48.82]], zoom: 17.5, duration: 850 });
  second.click();
  assert.equal($('recap-go').querySelector('summary').textContent, 'Aller au centre du carré');
  fitAtlas(0);
  assert.deepEqual(fits.at(-1), { points: [[2.35, 48.9], [2.354, 48.902], [2.351, 48.901]], zoom: 17.5, duration: 0 });

  // Le menu du récapitulatif reprend les mêmes actions que la révélation.
  assert.equal($('recap-go').querySelectorAll('a').length, 4);
  assert.match($('recap-go').querySelector('a').href, /\/maps\/search\//);
  assert.match($('recap-go').querySelector('a[href*="travelmode"]').href, /travelmode=walking/);
});

test('the last free round takes an ordinary pin and reveals only the official area', () => {
  const { document } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  document.body.dataset.state = 'guess';
  $('stage').classList.add('loaded');
  const bounds = [2.35, 48.9, 2.354, 48.902];
  const game = { index: 4, photos: [], rounds: [], verified: {} };
  game.photos[4] = { mission: true };
  const pins = [];
  const zones = [];
  const lines = [];
  const { placeGuess, showRoundResult } = runInNewContext([
    section('  function setAction(', '  function hintBandAxis('),
    section('  function showRoundResult(', '  function browseRound('),
    section('  function targetPoints(', '  let selectedRecap'),
    '({ placeGuess, showRoundResult })',
  ].join('\n'), {
    $, document, game, mapReady: true, reviewIndex: null, sound: { play() {} }, persistProgress() {},
    addPin(kind, point, options) { pins.push({ kind, point, options }); return { on() {} }; },
    clearMap() { pins.length = 0; }, setActiveSquares: (features) => zones.push(...features),
    setLines: (pairs) => lines.push(...pairs), map: { getCanvas: () => $('map') },
    squareContains, squareFeature, nearestPointInSquare, renderHud() {}, setLabelsHidden() {}, mountMap() {},
    setTimeout() {}, cancelAnimationFrame() {}, sweepId: 0, window: { scrollTo() {} }, ROUNDS: 5, MAX_POINTS: 5000,
    photoTitle: () => 'Carré n° 1', arrLabel: () => '18e', archiveCredit: String, showComparison() {},
    fmtInt: new Intl.NumberFormat('fr-FR'), formatDistance: String, tier: () => 1, STAMP: { 1: 'Perdu' },
    countUp() {}, total: () => 0, renderInsight() {},
  });
  const point = { lat: 48.86, lon: 2.342 };
  placeGuess({ lat: point.lat, lng: point.lon });
  assert.deepEqual({ ...game.guess }, point);
  assert.equal(pins[0].options.draggable, true);
  assert.equal($('action-btn').textContent, 'Valider ce point');
  assert.equal(zones.length, 0);

  document.body.dataset.state = 'reveal';
  game.photos[4] = { bounds, arr: 18, source: 'https://example.test/' };
  game.rounds[4] = { guess: point, d: 4500, pts: 1000 };
  showRoundResult(4);
  assert.deepEqual(pins.map(({ kind }) => kind), ['guess']);
  assert.deepEqual(zones, [squareFeature(bounds, 'answer')]);
  assert.deepEqual([...lines[0]], [point, nearestPointInSquare(point, bounds)]);
  assert.equal($('mission-zone').hidden, false);
  assert.equal($('res-place').textContent, '18e arrondissement');
  assert.equal($('sc-walk').textContent, 'du carré');
});
