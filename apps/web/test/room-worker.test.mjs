import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ROUNDS } from '../public/play/game-rules.mjs';
import { MAX_POINTS } from '../public/play/scoring.mjs';

const configPath = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const catalog = JSON.parse(readFileSync(new URL('../public/play/photos.json', import.meta.url), 'utf8')).photos;
const publicOrigin = 'https://parisdle.eliebrosset.com';
const rooms = '/api/rooms';

test('friends play a whole game in a private room over WebSockets', { timeout: 60_000 }, async (t) => {
  const { createTestHarness } = await import('wrangler');
  const server = createTestHarness({ workers: [{ configPath, vars: { PUBLIC_SITE_ORIGIN: publicOrigin } }] });
  const open = new Set();
  t.after(async () => {
    for (const socket of open) socket.close();
    await server.close();
  });
  const { url } = await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('DB');

  async function seat(path, name, status = 201, address = '10.0.0.1') {
    const response = await server.fetch(rooms + path, {
      method: 'POST', body: JSON.stringify({ name }),
      headers: { 'Content-Type': 'application/json', Origin: publicOrigin, 'CF-Connecting-IP': address },
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), publicOrigin);
    return data;
  }

  /** Un joueur branché : `until` attend le prochain état qui convient. */
  function connect({ code, token }) {
    const socket = new WebSocket(new URL(`${rooms}/${code}/socket`, url).href.replace(/^http/, 'ws'), ['parisdle', token]);
    open.add(socket);
    const player = { state: null, chat: [], slowed: 0, closed: null };
    const waiting = new Set();
    const check = () => { for (const wait of waiting) if (wait.matches(player)) { waiting.delete(wait); wait.resolve(player); } };
    socket.addEventListener('message', ({ data }) => {
      if (data === 'pong') player.pong = true;
      else {
        const message = JSON.parse(data);
        if (message.type === 'state') player.state = message;
        if (message.type === 'chat') player.chat.push(...message.messages);
        if (message.type === 'slow_down') player.slowed++;
      }
      check();
    });
    socket.addEventListener('close', ({ code: reason }) => { player.closed = reason; open.delete(socket); check(); });
    player.send = (type, data = {}) => socket.send(type === 'ping' ? 'ping' : JSON.stringify({ type, ...data }));
    player.leave = () => socket.close();
    player.until = (matches) => new Promise((resolve) => { waiting.add({ matches, resolve }); check(); });
    return player;
  }

  assert.equal((await server.fetch(rooms, { method: 'POST', headers: { Origin: 'https://other.example' } })).status, 403);
  assert.equal((await server.fetch(rooms + '/KTZPR/socket', { headers: { Origin: 'https://other.example', Upgrade: 'websocket' } })).status, 403);
  await seat('', '   ', 400);
  await seat('/KTZPR/players', 'Sami', 404);
  await seat('/nope/players', 'Sami', 404);

  const host = await seat('', 'Léa');
  assert.match(host.code, /^[A-HJKMNP-Z]{5}$/);
  const lea = connect(host);
  await lea.until(({ state }) => state?.players[0].online);
  const guest = await seat(`/${host.code.toLowerCase()}/players`, 'Sami');
  let sami = connect(guest);
  await lea.until(({ state }) => state.players.length === 2 && state.players[1].online);
  await sami.until(({ state }) => state);
  assert.equal(lea.state.host, lea.state.you);
  assert.doesNotMatch(JSON.stringify(lea.state), new RegExp(guest.token));

  // Discussion : visible par tous, texte brut, cadence limitée.
  sami.send('chat', { text: ' <b>Prêt</b> ' });
  await lea.until(({ chat }) => chat.some(({ text, name }) => text === '<b>Prêt</b>' && name === 'Sami'));
  for (let i = 0; i < 6; i++) sami.send('chat', { text: 'message ' + i });
  await sami.until(({ slowed }) => slowed === 2);
  sami.send('ping');
  await sami.until(({ pong }) => pong);

  // Seule la personne qui anime règle et lance la partie.
  sami.send('start');
  lea.send('settings', { settings: { timer: 120, area: 'quartier', arr: 5 } });
  await sami.until(({ state }) => state.settings.arr === 5);
  assert.equal(sami.state.phase, 'lobby');
  lea.send('start');

  const photo = (token, round) => server.fetch(`${rooms}/${host.code}/photo?round=${round}`, { headers: { Authorization: 'Bearer ' + token } });
  for (let round = 1; round <= ROUNDS; round++) {
    await Promise.all([lea, sami].map((player) => player.until(({ state }) => state.phase === 'guess' && state.round === round)));
    assert.doesNotMatch(JSON.stringify(sami.state), /"lat"|75005|uploads/);
    assert.equal((await photo('wrong', round)).status, 404);
    assert.equal((await photo(guest.token, round + 1)).status, 409);
    lea.send('guess', { round, point: { lat: 48.846, lon: 2.346 } });
    await sami.until(({ state }) => state.players[0].played);

    if (round === 2) {
      // Une connexion perdue en pleine manche rend la même place et le même score.
      const before = sami.state.players[1].total;
      sami.leave();
      await lea.until(({ state }) => !state.players[1].online);
      assert.equal(lea.state.phase, 'guess');
      sami = connect(guest);
      await sami.until(({ state }) => state?.round === 2);
      assert.equal(sami.state.players[1].total, before);
      await sami.until(({ chat }) => chat.some(({ text }) => text === '<b>Prêt</b>'));
    }
    sami.send('guess', { round, point: { lat: 48.9, lon: 2.25 } });
    await Promise.all([lea, sami].map((player) => player.until(({ state }) => state.phase === 'reveal' && state.round === round)));
    const { photo: place, guesses } = sami.state.reveal;
    assert.ok(catalog.some(({ id, place: name }) => id === place.id && name === place.place));
    assert.match(place.place, /75005/);
    assert.ok(guesses[0].pts > guesses[1].pts && guesses[0].pts <= MAX_POINTS);
    lea.send('next');
  }
  await Promise.all([lea, sami].map((player) => player.until(({ state }) => state.phase === 'end')));
  assert.equal(sami.state.recap.length, ROUNDS);

  const { DB } = await worker.getEnv();
  const { results } = await DB.prepare('SELECT * FROM challenge_attempts').all();
  assert.equal(results.length, 2);
  for (const row of results) {
    assert.equal(JSON.parse(row.rounds).length, ROUNDS);
    assert.equal(JSON.parse(row.game_options).kind, 'room');
    assert.doesNotMatch(JSON.stringify(row), new RegExp(`Léa|Sami|${host.code}|${guest.token}`));
  }

  // Le même siège ouvert ailleurs remplace la première connexion.
  const elsewhere = connect(guest);
  await sami.until(({ closed }) => closed === 4409);
  await elsewhere.until(({ state }) => state);

  // Exclusion : la connexion tombe, le jeton ne vaut plus rien et la porte se ferme.
  lea.send('kick', { player: elsewhere.state.you });
  await elsewhere.until(({ closed }) => closed === 4403);
  const stale = connect(guest);
  await stale.until(({ closed }) => closed === 4404);
  await seat(`/${host.code}/players`, 'Sami', 403);
  lea.send('lock', { locked: false });
  await lea.until(({ state }) => !state.locked);
  await seat(`/${host.code}/players`, 'Sami');

  // Essayer des codes au hasard est vite bloqué, sans gêner une autre connexion.
  const tries = await Promise.all(Array.from({ length: 40 }, () => server.fetch(rooms + '/ZZZZZ/players', {
    method: 'POST', body: '{"name":"x"}', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.9' },
  })));
  assert.ok(tries.some(({ status }) => status === 429));
  await seat('/ZZZZZ/players', 'Sami', 404, '10.0.0.2');

  lea.send('leave');
  await lea.until(({ closed }) => closed !== null);
});
