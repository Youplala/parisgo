import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { ROUNDS } from '../public/play/game-rules.mjs';
import { bestRound, peerStats, placeLabel, position, rankingSummary, topLabel } from '../public/play/ranking.mjs';
import { MAX_POINTS } from '../public/play/scoring.mjs';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');

test('rankings count the entire tie and round percentages conservatively', () => {
  assert.equal(rankingSummary({ count: 100, rank: 8, tied: 3 }), 'Top 10 % · 8e ex æquo sur 100 parties');
  assert.equal(topLabel({ count: 79, rank: 10, tied: 1 }), 'Top 12,7 %');
  assert.equal(topLabel({ count: 2000, rank: 1, tied: 1 }), 'Top 0,1 %');
  assert.equal(rankingSummary({ count: 6, rank: 1, tied: 6 }), '1er ex æquo sur 6 parties');
  assert.equal(rankingSummary({ count: 20, rank: 12, tied: 1 }), '12e sur 20 parties');
  assert.equal(rankingSummary({ count: 2 }), '');
  assert.equal(rankingSummary(undefined), '');
  assert.equal(peerStats({ average: 975, hints: 1 }, 7), 'Autres parties · 975 pts en moyenne · 16,7 % avec joker');
});

test('the result highlights the best relative round and clears the comparison in free play', () => {
  const { document } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const selected = [];
  $('recap-detail').scrollIntoView = () => {};
  const render = runInNewContext(source.slice(source.indexOf('  function renderRanking('), source.indexOf('  function renderEndStats(')) + '\nrenderRanking', {
    $, bestRound, position, placeLabel, topLabel, fmtInt: new Intl.NumberFormat('fr-FR'), ROUNDS, MAX_POINTS,
    selectRecap: (...args) => selected.push(args), reducedMotion: true,
    recapButtons: Array.from({ length: ROUNDS }, () => document.createElement('button')),
  });
  const rounds = [5, 1, 1, 8, 2].map((rank, index) => ({ rank, tied: index === 1 ? 2 : 1 }));
  render({ count: 20, rank: 4, tied: 1, average: 12500, rounds }, 15000);
  assert.equal($('ranking-top').textContent, 'Top 20 %');
  assert.equal($('ranking-place').textContent, '4e sur 20 parties');
  assert.equal($('ranking-gap').textContent, '+2 500 pts');
  assert.equal($('average-mark').style.left, '50%');
  $('ranking-best').click();
  assert.deepEqual(selected, [[2, true]]);
  render({ count: 4 }, 15000);
  assert.equal($('ranking-pending').hidden, false);
  assert.equal($('ranking-details').hidden, true);
  assert.equal($('average-mark').hidden, true);
  render(undefined, 4000);
  assert.equal($('ranking').hidden, true);
});
