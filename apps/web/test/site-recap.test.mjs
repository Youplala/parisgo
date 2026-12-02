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
  class Marker {
    setLngLat() { return this; }
    addTo() { return this; }
  }
  const { renderAtlas, fitAtlas } = runInNewContext([
    section('  function tier(', '  const EMOJI'),
    section('  function fillGoMenu(', '  // ---------- Fin'),
    section('  let selectedRecap', '  function renderEndInvite'),
    '({ renderAtlas, fitAtlas })',
  ].join('\n'), {
    $, document, markers, map: {}, maplibregl: { Marker }, Image: function () { return document.createElement('img'); },
    game: { photos: [photo, mission], rounds: [{ guess, pts: 100, d: 3200 }, { guess: missionGuess, pts: 5000, d: 0 }] },
    fitTo: (points, zoom, options) => fits.push({ points: Array.from(points, ({ lon, lat }) => [lon, lat]), zoom, duration: options.duration }),
    setTimeout: (callback) => callback(), matchMedia: () => ({ matches: false }),
    squareCenter, squareContains, squareFeature, nearestPointInSquare,
    imageUrl: String, esc: String, formatDistance: String, fmtInt: new Intl.NumberFormat('fr-FR'),
    photoTitle: (entry) => entry.place ?? entry.squareId, setActiveSquares() {}, setLines() {}, FICHE_URL: 'https://example.test/',
  });
  renderAtlas();
  assert.equal(fits.at(-1).zoom, 15);
  const [first, second] = $('end-rounds').querySelectorAll('button');
  first.click();
  assert.deepEqual(fits.at(-1), { points: [[2.37, 48.85], [2.42, 48.82]], zoom: 17.5, duration: 850 });
  second.click();
  fitAtlas(0);
  assert.deepEqual(fits.at(-1), { points: [[2.35, 48.9], [2.354, 48.902], [2.351, 48.901]], zoom: 17.5, duration: 0 });

  // Le menu du récapitulatif reprend les mêmes actions que la révélation.
  assert.equal($('recap-go').querySelectorAll('a').length, 4);
  assert.match($('recap-go').querySelector('a').href, /\/maps\/search\//);
  assert.match($('recap-go').querySelector('a[href*="travelmode"]').href, /travelmode=walking/);
});
