import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { dayNumber, ROUNDS } from '../public/play/game-rules.mjs';

const html = await readFile(new URL('../public/play/index.html', import.meta.url), 'utf8');
const source = await readFile(new URL('../public/play/game.js', import.meta.url), 'utf8');
const lobby = source.slice(source.indexOf('  function renderDailyCard('), source.indexOf('  // ---------- Démarrage'));

test('the slide shows the Paris date and the next action for a fresh, resumed or completed edition', () => {
  const { document } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const render = runInNewContext(lobby + '\nrenderDailyCard', {
    $, dayNumber, ROUNDS, fmtInt: new Intl.NumberFormat('fr-FR'), tier: () => 4, EMOJI: { 4: '🟩' },
    capitalise: (s) => s[0].toUpperCase() + s.slice(1), untilParisMidnight: () => '6 h 00',
    fmtEdition: new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'UTC' }),
  });
  const day = '2026-12-15';
  const rounds = Array.from({ length: ROUNDS }, () => ({ pts: 3000 }));
  render(day, []);
  assert.equal($('lobby-date').dateTime, day);
  assert.equal($('lobby-date').textContent, 'Mardi 15 décembre 2026');
  assert.equal($('lobby-number').textContent, '22');
  assert.equal($('daily-title').textContent, 'Jouer la partie du jour');
  render(day, rounds.slice(0, 2));
  assert.equal($('daily-title').textContent, 'Reprendre la partie du jour');
  assert.equal($('daily-status').textContent, 'Manche 3/5');
  render(day, rounds);
  assert.match($('daily-title').textContent, /^15\s000 pts/);
  assert.match($('daily-status').textContent, /Revoir ma partie.*6 h 00/);
});

test('the slide keeps both image credits and updates the archive reference without markup', () => {
  const { document } = parseHTML(html);
  const $ = (id) => document.getElementById(id);
  const demoPair = { place: 'Paris <b>', author1970: 'Jean B.', author: 'Ella P.', callNumber: '2-DP-123' };
  const show = runInNewContext(lobby + '\nshowLobbyPair', {
    $, demoPair, lobbyPhoto: null, capitalise: String, showComparison() {}, wiggleCompare() {}, lobbySplit: 50, reducedMotion: true,
  });
  show();
  assert.equal($('lob-number').textContent, '2-DP-123');
  assert.equal($('lob-place').textContent, 'Paris <b>');
  assert.equal($('lob-place').children.length, 0);
  assert.match($('lob-archive').textContent, /1970 · Jean B\., BHVP/);
  assert.match($('lob-present').textContent, /Ella P\., Observatoire photo participatif/);
  demoPair.callNumber = null;
  demoPair.author = '';
  show();
  assert.equal($('lob-number').textContent, '');
  assert.match($('lob-present').textContent, /Contributeur anonyme/);
});
