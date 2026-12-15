import assert from 'node:assert/strict';
import test from 'node:test';
import { ROUNDS } from '../public/play/game-rules.mjs';
import { cleanMessage, cleanName, MAX_PLAYERS, readCode, roomSettings } from '../public/play/salon/room-rules.mjs';
import { MAX_POINTS } from '../public/play/scoring.mjs';
import * as game from '../worker/room-game.mjs';

const ids = Array.from({ length: ROUNDS }, (_, i) => 'photo-' + i);
const photos = new Map(ids.map((id, i) => [id, { id, lat: 48.85 + i / 100, lon: 2.35, place: 'Lieu ' + i, before: 'secret-' + i }]));
const near = (round) => ({ round, point: { lat: photos.get(ids[round - 1]).lat, lon: 2.35 } });
const far = (round) => ({ round, point: { lat: 48.9, lon: 2.25 } });

function room(...names) {
  const state = game.createRoom('KTZPR', null, 0);
  const players = names.map((name) => game.join(state, name, 0).player);
  const here = new Set(players.map(({ id }) => id));
  game.setPresence(state, here, 0);
  return { state, players, here };
}

test('reads a code however it was typed and refuses confusable letters', () => {
  assert.equal(readCode(' ktz-pr '), 'KTZPR');
  for (const wrong of ['KTZP', 'KTZPRS', 'KTZPO', 'KIZPR', 'KLZPR', '', null]) assert.equal(readCode(wrong), null);
});

test('cleans names and messages', () => {
  assert.equal(cleanName('  Léa \n\t du   13e  '), 'Léa du 13e');
  assert.equal(cleanName('a‮bc​'), 'abc');
  assert.equal([...cleanName('🗼'.repeat(40))].length, 16);
  assert.equal(cleanMessage('x'.repeat(500)).length, 200);
  for (const wrong of ['   ', '​', null, 12, {}]) assert.equal(cleanName(wrong), '');
  assert.deepEqual(roomSettings({ timer: 1, area: 'lune', arr: 99 }), { timer: 60, area: 'paris', arr: 11 });
});

test('everyone plays the same photo and the round ends when all have answered', () => {
  const { state, players: [lea, sami] } = room('Léa', 'Sami');
  assert.equal(game.canStart(state, sami.id), false);
  assert.equal(game.canStart(state, lea.id), true);
  game.start(state, ids, 0);
  game.guess(state, lea.id, near(1), photos, 5000);
  assert.equal(game.tick(state, 5000), false);
  assert.equal(state.phase, 'guess');

  // Tant que tout le monde n’a pas joué, ni le lieu ni les repères ne sortent du serveur.
  const hidden = JSON.stringify(game.view(state, sami.id, photos, 5000));
  assert.doesNotMatch(hidden, /secret|Lieu|"lat"|photo-/);
  assert.match(hidden, /"played":true/);
  assert.equal(game.view(state, sami.id, photos, 5000).players[0].total, 0);

  game.guess(state, sami.id, far(1), photos, 9000);
  game.tick(state, 9000);
  assert.equal(state.phase, 'reveal');
  const shown = game.view(state, sami.id, photos, 9000);
  assert.equal(shown.reveal.photo.place, 'Lieu 0');
  assert.equal(shown.players[0].total, MAX_POINTS);
  assert.ok(shown.reveal.guesses[1].pts < MAX_POINTS && shown.reveal.guesses[1].d > 5000);
});

test('a validated answer cannot be changed and a late or wrong one is ignored', () => {
  const { state, players: [lea, sami] } = room('Léa', 'Sami');
  game.start(state, ids, 0);
  game.guess(state, lea.id, far(1), photos, 1000);
  const first = structuredClone(lea.rounds);
  game.guess(state, lea.id, near(1), photos, 2000);
  assert.deepEqual(lea.rounds, first);
  game.guess(state, sami.id, near(2), photos, 2000);
  game.guess(state, sami.id, { round: 1, point: { lat: 'x', lon: 2 } }, photos, 2000);
  game.guess(state, sami.id, near(1), photos, state.endsAt + game.LATE + 1);
  assert.equal(sami.rounds.length, 0);
});

test('time closes the round, then the next one opens alone', () => {
  const { state, players: [lea, sami] } = room('Léa', 'Sami');
  game.start(state, ids, 0);
  game.guess(state, lea.id, near(1), photos, 1000);
  game.tick(state, 60_000);
  assert.equal(state.phase, 'guess');
  const end = game.nextAlarm(state, 60_000);
  assert.equal(end, 60_000 + game.LATE);
  game.tick(state, end);
  assert.equal(state.phase, 'reveal');
  assert.deepEqual(sami.rounds, [{ guess: null, d: null, pts: 0, reason: 'time', hintCost: 0 }]);
  game.next(state, sami.id, end);
  assert.equal(state.phase, 'reveal');
  game.tick(state, end + game.REVEAL);
  assert.deepEqual([state.phase, state.round], ['guess', 1]);
});

test('a short cut keeps the seat, a long one does not block the others', () => {
  const { state, players: [lea, sami], here } = room('Léa', 'Sami');
  game.start(state, ids, 0);
  here.delete(sami.id);
  game.setPresence(state, here, 1000);
  game.guess(state, lea.id, near(1), photos, 2000);
  game.tick(state, 2000);
  assert.equal(state.phase, 'guess');
  assert.equal(game.nextAlarm(state, 2000), 1000 + game.ABSENT);
  here.add(sami.id);
  game.setPresence(state, here, 5000);
  game.tick(state, 5000);
  game.guess(state, sami.id, near(1), photos, 6000);
  game.tick(state, 6000);
  assert.deepEqual([state.phase, sami.rounds[0].pts], ['reveal', MAX_POINTS]);
  game.next(state, lea.id, 7000);
  here.delete(sami.id);
  game.setPresence(state, here, 8000);
  game.guess(state, lea.id, near(2), photos, 9000);
  game.tick(state, 8000 + game.ABSENT);
  assert.deepEqual([state.phase, sami.rounds[1].reason], ['reveal', 'absent']);
});

test('the game waits for someone when nobody is connected, then the room closes', () => {
  const { state, players: [lea], here } = room('Léa');
  game.start(state, ids, 0);
  game.setPresence(state, new Set(), 1000);
  game.tick(state, 1000 + game.ABSENT);
  assert.equal(state.phase, 'reveal');
  assert.equal(game.tick(state, 300_000), false);
  assert.equal(state.phase, 'reveal');
  assert.equal(game.nextAlarm(state, 300_000), 1000 + game.EMPTY);
  game.setPresence(state, here, 310_000);
  game.tick(state, 310_000);
  assert.deepEqual([state.phase, state.round], ['guess', 1]);
  game.setPresence(state, new Set(), 320_000);
  assert.equal(game.tick(state, 320_000 + game.EMPTY), true);
  assert.ok(lea);
});

test('the host can exclude someone, which closes the door until it is reopened', () => {
  const { state, players: [lea, sami, zoe] } = room('Léa', 'Sami', 'Zoé');
  assert.equal(game.kick(state, sami.id, zoe.id, 0), false);
  assert.equal(game.kick(state, lea.id, lea.id, 0), false);
  assert.equal(game.kick(state, lea.id, zoe.id, 0), true);
  assert.deepEqual(game.join(state, 'Zoé', 0), { error: 'room_locked' });
  game.setLocked(state, sami.id, false);
  assert.equal(state.locked, true);
  game.setLocked(state, lea.id, false);
  assert.equal(game.join(state, 'Max', 0).player.color, zoe.color);
});

test('another player takes over when the host leaves or stays away', () => {
  const { state, players: [lea, sami, zoe], here } = room('Léa', 'Sami', 'Zoé');
  here.delete(lea.id);
  game.setPresence(state, here, 1000);
  game.tick(state, 1000 + game.HOST_ABSENT - 1);
  assert.equal(state.host, lea.id);
  game.tick(state, 1000 + game.HOST_ABSENT);
  assert.equal(state.host, sami.id);
  game.leave(state, sami.id, 40_000);
  assert.equal(state.host, zoe.id);
});

test('a full room gives an abandoned seat to a newcomer', () => {
  const { state, players, here } = room(...Array.from({ length: MAX_PLAYERS }, () => 'Ami'));
  assert.deepEqual(players.map(({ name }) => name).slice(0, 3), ['Ami', 'Ami 2', 'Ami 3']);
  assert.equal(new Set(players.map(({ color }) => color)).size, MAX_PLAYERS);
  here.delete(players[3].id);
  game.setPresence(state, here, 0);
  assert.deepEqual(game.join(state, 'Nina', game.SEAT_ABSENT - 1), { error: 'room_full' });
  assert.equal(game.join(state, 'Nina', game.SEAT_ABSENT).player.color, players[3].color);
  assert.equal(state.players.length, MAX_PLAYERS);
});

test('a friend can join at any moment, and the final recap stays readable', () => {
  const { state, players: [lea], here } = room('Léa');
  const arrive = (name, now) => {
    const { player } = game.join(state, name, now);
    here.add(player.id);
    game.setPresence(state, here, now);
    return player;
  };
  game.start(state, ids, 0);
  for (let round = 1; round <= ROUNDS; round++) {
    const now = round * 1000;
    for (const player of state.players) game.guess(state, player.id, near(round), photos, now);
    game.tick(state, now);
    assert.equal(state.phase, 'reveal');
    if (round === 2) arrive('Sami', now);
    game.next(state, lea.id, now);
  }
  arrive('Zoé', 9000);
  assert.equal(state.phase, 'end');
  const end = game.view(state, lea.id, photos, 9000);
  assert.deepEqual(end.players.map(({ total }) => total), [5 * MAX_POINTS, 3 * MAX_POINTS, 0]);
  assert.equal(end.recap.length, ROUNDS);
  // Seules les personnes qui ont joué comptent dans les statistiques, sans leur pseudo.
  const saved = game.attempts(state);
  assert.equal(saved.length, 2);
  assert.equal(saved[1].rounds.length, ROUNDS);
  assert.equal(new Set(saved.map(({ options }) => options.game)).size, 1);
  assert.doesNotMatch(JSON.stringify(saved), /Léa|Sami|KTZPR/);
  game.start(state, ids, 10_000);
  assert.deepEqual(lea.rounds, []);
});
