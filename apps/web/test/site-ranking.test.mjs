import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { ROUNDS } from '../public/play/game-rules.mjs';
import { bestRound, peerStats, rankingSummary, roundFact } from '../public/play/ranking.mjs';
import { drawDistribution } from '../public/play/distribution.mjs';
import { MAX_POINTS } from '../public/play/scoring.mjs';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const distribution = [5, 15, 30, 40, 10];

test('the share message compares percentages without revealing positions or audience size', () => {
  assert.equal(rankingSummary({ distribution, top: 14.4 }), 'Top 14,4 %');
  assert.equal(rankingSummary({ distribution, top: 65, ahead: 34.7 }), 'Devant 34,7 % des autres scores');
  assert.equal(rankingSummary({ distribution, top: 100, ahead: 0 }), '');
  assert.equal(rankingSummary(undefined), '');
  assert.equal(peerStats({ average: 975, hintRate: 16.7 }), 'Autres parties · 975 pts en moyenne · 16,7 % avec joker');
});

test('round insights use precision, perfect scores and jokers only when supported by the data', () => {
  const perfect = { pts: 5000, d: 25 };
  const regular = { pts: 2600, d: 1400 };
  const stats = { average: 2300, overTwoKm: 60, hintRate: 15, farther: 71.2, perfectRate: 7 };
  assert.match(roundFact([perfect], 0, stats), /7 %.*5 000/);
  assert.match(roundFact([regular], 0, stats), /71,2 %/);
  assert.match(roundFact([perfect, regular], 1, stats), /60 %.*2 km/);
  assert.match(roundFact([perfect, regular, regular], 2, stats), /15 %/);
  assert.equal(roundFact([{ d: null }], 0, stats), '');
  assert.doesNotMatch(roundFact([regular], 0), /%|autres/);
  assert.match(roundFact([regular, perfect], 1), /1 375 m/);
});

test('the histogram shows the whole last interval, accessible values and no stale bars', () => {
  const { document } = parseHTML(html);
  const chart = document.getElementById('round-chart');
  drawDistribution(chart, { distribution, average: 2700 }, 5000, MAX_POINTS);
  assert.equal(chart.querySelectorAll('.columns span').length, 5);
  assert.equal(chart.querySelector('.columns').lastElementChild.className, 'my-bin');
  const input = chart.querySelector('input');
  assert.equal(input.getAttribute('aria-valuetext'), '4 000–5 000 pts · 10 %');
  input.value = '0';
  input.oninput();
  assert.equal(chart.querySelector('.interval').textContent, '0–999 pts · 5 %');
  drawDistribution(chart, undefined, 0, MAX_POINTS);
  assert.equal(chart.hidden, true);
  assert.equal(chart.children.length, 0);
});

test('the biggest gain can beat a perfect round on an easier photo', () => {
  const { document } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const selected = [];
  $('recap-detail').scrollIntoView = () => {};
  const game = { rounds: [5000, 4100, 1800, 2000, 2100].map((pts) => ({ pts })) };
  const render = runInNewContext(source.slice(source.indexOf('  function renderRanking('), source.indexOf('  function renderEndStats(')) + '\nrenderRanking', {
    $, bestRound, game, drawDistribution, rankingSummary, fmtInt: new Intl.NumberFormat('fr-FR'), ROUNDS, MAX_POINTS,
    selectRecap: (...args) => selected.push(args), reducedMotion: true,
    recapButtons: Array.from({ length: ROUNDS }, () => document.createElement('button')),
  });
  const rounds = [4800, 1500, 2400, 2300, 1500].map((average) => ({ average }));
  render({ distribution, top: 20, average: 12500, rounds }, 15000);
  assert.equal($('ranking-top').textContent, 'Top 20 %');
  assert.equal($('ranking-gap').textContent, '+2 500 pts');
  assert.match($('ranking-best').textContent, /Manche 2.*2 600 pts/);
  $('ranking-best').click();
  assert.deepEqual(selected, [[1, true]]);
  assert.equal(bestRound([{ pts: 123 }], [{ average: 123 }]), null);
  render(undefined, 4000);
  assert.equal($('ranking').hidden, true);
  assert.equal($('end-bar').hidden, false);
});
