import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { distanceMetres, ROUNDS } from '../public/play/daily.mjs';
import { pointsFor } from '../public/play/scoring.mjs';

const configPath = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const api = '/api/challenges';

test('D1 records one score per round and lets a friend play the same photos', async (t) => {
  const { createTestHarness } = await import('wrangler');
  const server = createTestHarness({ workers: [{ configPath }] });
  t.after(() => server.close());
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('DB');

  for (const asset of ['/play/photos.json', '/play/daily.mjs', '/play/daily-pool.mjs', '/assets/data/vitrine.json']) {
    assert.equal((await server.fetch(asset)).status, 404, asset);
  }

  async function request(path, { body, token, status = 200 } = {}) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await server.fetch(api + path, { method: body ? 'POST' : 'GET', headers, body: JSON.stringify(body) });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    return data;
  }

  const guess = { lat: 48.8566, lon: 2.3522 };
  const host = await request('', { body: { invite: null }, status: 201 });
  assert.deepEqual(host.nextPhoto, { unavailable: false });
  assert.equal(host.shareId, null);
  assert.deepEqual(host.rounds, []);
  await request('/current', { status: 404 });
  await request('/current/photo?round=1', { status: 404 });
  await request('/current/photo?round=2', { token: host.token, status: 409 });
  await request('/' + host.token, { status: 404 });
  await request('/current/guess', { token: host.token, body: { number: 2, guess }, status: 409 });
  await request('/current/guess', { token: host.token, body: { number: 1, guess: { lat: null, lon: 0 } }, status: 400 });

  let upstreamPhoto;
  let upstreamRedirect = true;
  t.mock.method(globalThis, 'fetch', async (input) => {
    upstreamPhoto = new URL(input?.url ?? input);
    if (upstreamRedirect) return Response.redirect('https://example.com/answer.jpg');
    return new Response(new Uint8Array([255, 216, 255, 217]), { headers: {
      'Content-Type': 'image/jpeg', 'Content-Disposition': 'inline; filename="answer.jpg"',
    } });
  });
  await request('/current/photo?round=1', { token: host.token, status: 502 });
  upstreamRedirect = false;
  const image = await server.fetch(api + '/current/photo?round=1', { headers: { Authorization: 'Bearer ' + host.token } });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('Content-Type'), 'image/jpeg');
  assert.equal(image.headers.get('Content-Disposition'), null);
  assert.equal(image.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), new Uint8Array([255, 216, 255, 217]));
  assert.equal(upstreamPhoto.origin, 'https://i0.wp.com');
  assert.equal(upstreamPhoto.searchParams.get('strip'), 'all');

  const results = await Promise.all([
    request('/current/guess', { token: host.token, body: { number: 1, guess, pts: 999999 } }),
    request('/current/guess', { token: host.token, body: { number: 1, guess: { lat: 48.9, lon: 2.4 } } }),
  ]);
  assert.deepEqual(results[0], results[1]);
  let state = await request('/current', { token: host.token });
  assert.deepEqual(state, results[0]);
  assert.equal(state.rounds.length, 1);
  const first = state.rounds[0];
  assert.equal(upstreamPhoto.pathname, '/' + first.photo.before);
  assert.ok(first.photo.place);
  assert.deepEqual(state.nextPhoto, { unavailable: false });
  await request('/current/photo?round=1', { token: host.token, status: 409 });
  assert.equal(first.pts, pointsFor(distanceMetres(first.guess, first.photo)));

  for (let number = 2; number <= ROUNDS; number++) {
    state = await request('/current/guess', { token: host.token, body: { number, guess } });
  }
  assert.equal(state.nextPhoto, null);
  assert.notEqual(state.shareId, host.token);
  const total = state.rounds.reduce((sum, round) => sum + round.pts, 0);
  assert.deepEqual(await request('/' + state.shareId), { score: total });
  await request('/current', { token: state.shareId, status: 404 });

  const friend = await request('', { body: { invite: state.shareId }, status: 201 });
  assert.notEqual(friend.token, host.token);
  assert.equal(friend.opponent, total);
  assert.deepEqual(friend.nextPhoto, host.nextPhoto);
  let replay;
  for (let number = 1; number <= ROUNDS; number++) {
    replay = await request('/current/guess', { token: friend.token, body: { number, guess: null } });
  }
  assert.deepEqual(replay.rounds.map(({ photo }) => photo.id), state.rounds.map(({ photo }) => photo.id));
  assert.deepEqual(await request('/' + replay.shareId), { score: 0 });
  assert.deepEqual(await request('/' + state.shareId), { score: total });
});
