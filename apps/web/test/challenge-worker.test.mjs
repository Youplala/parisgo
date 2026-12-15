import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { dailyIds, distanceMetres, parisDate, ROUNDS } from '../public/play/daily.mjs';
import { distanceToSquare } from '../public/play/mission.mjs';
import { pointsFor } from '../public/play/scoring.mjs';

const configPath = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const api = '/api/challenges';

test('D1 records one score per round and lets a friend play the same photos', async (t) => {
  const { createTestHarness } = await import('wrangler');
  const origin = 'https://youplala.github.io';
  const publicOrigin = 'https://parisdle.eliebrosset.com';
  const server = createTestHarness({ workers: [{
    configPath, vars: { CLIENT_ORIGIN: origin, PUBLIC_SITE_ORIGIN: publicOrigin },
  }] });
  t.after(() => server.close());
  await server.listen();
  const worker = server.getWorker();
  await worker.applyD1Migrations('DB');

  for (const asset of ['/play/photos.json', '/play/daily.mjs', '/play/daily-pool.mjs']) {
    assert.equal((await server.fetch(asset)).status, 404, asset);
  }
  assert.equal((await server.fetch('/assets/data/vitrine.json')).status, 200);
  assert.equal((await server.fetch(api + '/lobby', { headers: { Origin: 'https://other.example' } })).status, 403);
  for (const allowedOrigin of [origin, publicOrigin]) {
    const preflight = await server.fetch(api + '/current/guess', {
      method: 'OPTIONS', headers: { Origin: allowedOrigin, 'Access-Control-Request-Method': 'POST' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), allowedOrigin);
    assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /Authorization/);
    assert.match(preflight.headers.get('Vary'), /Origin/);
    const lobby = await server.fetch(api + '/lobby', { headers: { Origin: allowedOrigin } });
    assert.equal(lobby.status, 200);
    assert.equal(lobby.headers.get('Access-Control-Allow-Origin'), allowedOrigin);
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
  const nextFields = ['hasHint', 'hintCost', 'mission', 'stripX', 'unavailable'];
  assert.deepEqual(Object.keys(host.nextPhoto).sort(), nextFields);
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
    // The new Observatoire website no longer serves these uploads. Old Photon
    // cache entries can conceal the 404, so exercise a cold image request.
    if (upstreamPhoto.pathname.startsWith('/observatoire-photo.paris/')) {
      return new Response('Remote image not found', { status: 404 });
    }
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
  const source = upstreamPhoto.pathname;

  const requestHint = (token, region) => server.fetch(api + '/current/hint', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ number: 1, cost: 500, region }),
  });
  const invalidHint = await requestHint(host.token, { x: 40, y: 59 });
  assert.equal(invalidHint.status, 400);
  await invalidHint.arrayBuffer();
  assert.equal((await request('/current', { token: host.token })).nextPhoto.hintCost, 0);

  const selectedRegion = { x: 42, y: 28 };
  const hint = await requestHint(host.token, selectedRegion);
  assert.equal(hint.status, 200);
  assert.equal(hint.headers.get('X-Parisdle-Hint-Cost'), '500');
  assert.deepEqual(JSON.parse(hint.headers.get('X-Parisdle-Hint-Region')), selectedRegion);
  assert.equal(upstreamPhoto.searchParams.get('crop'), '42,28,38,42');
  await hint.arrayBuffer();
  const resumedHint = (await request('/current', { token: host.token })).nextPhoto;
  assert.equal(resumedHint.hintCost, 500);
  assert.deepEqual(resumedHint.hintRegion, selectedRegion);
  const retriedHint = await requestHint(host.token, { x: 0, y: 0 });
  assert.equal(retriedHint.status, 200);
  assert.equal(upstreamPhoto.searchParams.get('crop'), '42,28,38,42');
  await retriedHint.arrayBuffer();

  for (const [axis, crop] of [['y', '0,32,100,16'], ['x', '32,0,16,100']]) {
    const bandGame = await request('', { body: { invite: null }, status: 201 });
    const invalidBand = await requestHint(bandGame.token, { type: 'band', [axis]: 85 });
    assert.equal(invalidBand.status, 400);
    await invalidBand.arrayBuffer();
    assert.equal((await request('/current', { token: bandGame.token })).nextPhoto.hintCost, 0);

    const band = { type: 'band', [axis]: 32 };
    const bandHint = await requestHint(bandGame.token, { ...band, h: 100 });
    assert.equal(bandHint.status, 200);
    assert.equal(bandHint.headers.get('X-Parisdle-Hint-Cost'), '500');
    assert.deepEqual(JSON.parse(bandHint.headers.get('X-Parisdle-Hint-Region')), band);
    assert.equal(upstreamPhoto.searchParams.get('crop'), crop);
    assert.equal(upstreamPhoto.searchParams.get('w'), '1600');
    await bandHint.arrayBuffer();
    const resumedBand = (await request('/current', { token: bandGame.token })).nextPhoto;
    assert.deepEqual(resumedBand.hintRegion, band);
    assert.equal(resumedBand.hintCost, 500);
    const retriedBand = await requestHint(bandGame.token, { type: 'band', [axis === 'x' ? 'y' : 'x']: 84 });
    assert.equal(retriedBand.status, 200);
    assert.equal(upstreamPhoto.searchParams.get('crop'), crop);
    await retriedBand.arrayBuffer();
  }

  const results = await Promise.all([
    request('/current/guess', { token: host.token, body: { number: 1, guess, pts: 999999 } }),
    request('/current/guess', { token: host.token, body: { number: 1, guess: { lat: 48.9, lon: 2.4 } } }),
  ]);
  assert.deepEqual(results[0], results[1]);
  let state = await request('/current', { token: host.token });
  assert.deepEqual(state, results[0]);
  assert.equal(state.rounds.length, 1);
  const first = state.rounds[0];
  assert.equal(source, '/' + first.photo.before.replace(/^observatoire-photo\.paris\//, 'opppp.cartes.xyz/'));
  assert.ok(first.photo.place);
  assert.deepEqual(Object.keys(state.nextPhoto).sort(), nextFields);
  assert.equal(state.nextPhoto.hintCost, 0);
  await request('/current/photo?round=1', { token: host.token, status: 409 });
  assert.equal(first.pts, Math.max(0, pointsFor(distanceMetres(first.guess, first.photo)) - 500));

  // Un repère en dehors de la grille reste une réponse valide pour la dernière photo.
  const outsideGrid = { lat: 48.846, lon: 2.227 };
  for (let number = 2; number <= ROUNDS; number++) {
    if (number === ROUNDS) {
      assert.equal(state.nextPhoto.mission, true);
      assert.equal(state.nextPhoto.hasHint, false);
      assert.deepEqual(Object.keys(state.nextPhoto).sort(), nextFields);
    }
    const nextImage = await server.fetch(api + '/current/photo?round=' + number, {
      headers: { Authorization: 'Bearer ' + host.token },
    });
    assert.equal(nextImage.status, 200, 'free-play photo ' + number);
    assert.equal(nextImage.headers.get('Content-Type'), 'image/jpeg');
    await nextImage.arrayBuffer();
    state = await request('/current/guess', { token: host.token, body: { number, guess: number === ROUNDS ? outsideGrid : guess } });
  }
  const last = state.rounds.at(-1);
  assert.deepEqual(last.guess, outsideGrid);
  assert.equal(last.d, Math.round(distanceToSquare(outsideGrid, last.photo.bounds)));
  assert.equal(last.photo.lat, undefined);
  assert.equal(last.photo.lon, undefined);
  assert.equal(state.nextPhoto, null);
  assert.equal(state.comparison, undefined);
  assert.notEqual(state.shareId, host.token);
  const total = state.rounds.reduce((sum, round) => sum + round.pts, 0);
  assert.deepEqual(await request('/' + state.shareId), { score: total });
  await request('/current', { token: state.shareId, status: 404 });

  const friend = await request('', { body: { invite: state.shareId }, status: 201 });
  assert.notEqual(friend.token, host.token);
  assert.equal(friend.opponent, total);
  assert.deepEqual(Object.keys(friend.nextPhoto).sort(), nextFields);
  const legacyHint = await requestHint(friend.token);
  assert.equal(legacyHint.status, 200);
  assert.equal(legacyHint.headers.get('X-Parisdle-Hint-Region'), null);
  assert.equal(upstreamPhoto.searchParams.get('crop'), `${Math.round(friend.nextPhoto.stripX * 100)},0,38,100`);
  await legacyHint.arrayBuffer();
  let replay;
  for (let number = 1; number <= ROUNDS; number++) {
    replay = await request('/current/guess', { token: friend.token, body: { number, guess: null } });
  }
  assert.deepEqual(replay.rounds.map(({ photo }) => photo.id), state.rounds.map(({ photo }) => photo.id));
  assert.equal(replay.comparison, undefined);
  assert.deepEqual(await request('/' + replay.shareId), { score: 0 });
  assert.deepEqual(await request('/' + state.shareId), { score: total });

  const [west, south] = last.photo.bounds;
  const onCorner = { lat: south, lon: west };
  const retryMission = await request('', { body: { invite: state.shareId }, status: 201 });
  let result;
  for (let number = 1; number <= ROUNDS; number++) {
    result = await request('/current/guess', {
      token: retryMission.token, body: { number, guess: number === ROUNDS ? onCorner : null },
    });
  }
  assert.deepEqual(result.rounds.at(-1).guess, onCorner);
  assert.equal(result.rounds.at(-1).d, 0);
  assert.equal(result.rounds.at(-1).pts, 5000);

  // The protected API must use the same neighbourhood-friendly scale as the browser.
  for (const [metres, expected] of [[99, 5000], [1000, 3704]]) {
    const nearby = await request('', { body: { invite: state.shareId }, status: 201 });
    const nearbyGuess = { lat: first.photo.lat + metres / 6371008.8 * 180 / Math.PI, lon: first.photo.lon };
    const scored = await request('/current/guess', {
      token: nearby.token, body: { number: 1, guess: nearbyGuess },
    });
    assert.equal(scored.rounds[0].d, metres);
    assert.equal(scored.rounds[0].pts, expected);
    assert.equal((await request('/current', { token: nearby.token })).rounds[0].pts, expected);
  }

  const today = parisDate();
  const [daily, again] = await Promise.all([
    request('', { body: { date: today }, status: 201 }),
    request('', { body: { date: today }, status: 201 }),
  ]);
  assert.equal(daily.kind, 'daily');
  assert.equal(daily.date, today);
  const env = await worker.getEnv();
  const drawn = JSON.parse(await env.DB.prepare('SELECT photo_ids FROM daily_draws WHERE day = ?').bind(today).first('photo_ids'));
  const publicPairs = (await (await server.fetch('/assets/data/vitrine.json')).json()).pairs;
  for (const token of [daily.token, again.token]) {
    const stored = await env.DB.prepare('SELECT photo_ids FROM challenge_attempts WHERE token = ?').bind(token).first('photo_ids');
    assert.deepEqual(JSON.parse(stored), drawn);
  }
  assert.equal(drawn.some((id) => publicPairs.some((photo) => photo.id === id)), false);
  const date = '2026-11-30';
  const archives = await Promise.all([
    request('', { body: { date }, status: 201 }),
    request('', { body: { date }, status: 201 }),
  ]);
  for (const archive of archives) {
    const archiveIds = await env.DB.prepare('SELECT photo_ids FROM challenge_attempts WHERE token = ?').bind(archive.token).first('photo_ids');
    assert.deepEqual(JSON.parse(archiveIds), dailyIds(date));
  }

  await t.test('only completed, unexpired daily games on the same draw contribute to the comparison', async () => {
    async function finishDaily(token, point, hasPeers = false) {
      let result;
      for (let number = 1; number <= ROUNDS; number++) {
        result = await request('/current/guess', { token, body: { number, guess: point, pts: 99999 } });
        if (number < ROUNDS && hasPeers) {
          assert.deepEqual(Object.keys(result.comparison), ['rounds']);
          assert.equal(result.comparison.rounds.length, number);
          assert.equal(result.comparison.rounds.at(-1).distribution.length, 5);
        } else if (number < ROUNDS) assert.equal(result.comparison, undefined);
      }
      return result;
    }
    const first = await finishDaily(daily.token, guess);
    assert.equal(first.comparison, undefined);
    const skipped = await finishDaily(again.token, null);
    assert.equal(skipped.comparison, undefined);
    const added = [];
    for (const point of [guess, { lat: 0, lon: 0 }, { lat: 0, lon: 0 }, guess]) {
      const { token } = await request('', { body: { date: today }, status: 201 });
      added.push({ token, ...await finishDaily(token, point, added.length === 3) });
    }
    assert.equal(added[2].comparison, undefined);
    const sum = first.rounds.reduce((n, r) => n + r.pts, 0);
    const expected = added[3].comparison;
    assert.deepEqual(Object.keys(expected).sort(), ['ahead', 'average', 'distribution', 'rounds', 'top']);
    // Trois scores égaux en tête de cinq parties. La moyenne et les barres excluent la nôtre.
    assert.equal(expected.top, 60);
    assert.equal(expected.ahead, 50);
    assert.equal(expected.average, Math.round(sum / 2));
    const buckets = Array(5).fill(0);
    buckets[0] = 50;
    buckets[Math.min(4, Math.floor(sum / 5000))] += 50;
    assert.deepEqual(expected.distribution, buckets);
    for (const [i, stats] of expected.rounds.entries()) {
      assert.deepEqual(Object.keys(stats).sort(), ['average', 'distribution', 'farther', 'hintRate', 'overTwoKm', 'perfectRate']);
      assert.equal(stats.average, Math.round(first.rounds[i].pts / 2));
      assert.equal(stats.farther, 50);
      assert.equal(stats.hintRate, 0);
    }
    assert.deepEqual((await request('/current', { token: daily.token })).comparison, expected);
    const retry = await request('/current/guess', { token: daily.token, body: { number: 5, guess: null } });
    assert.deepEqual(retry.comparison, expected);
    const last = await request('/current', { token: added[1].token });
    assert.equal(last.comparison.top, 100);
    assert.equal(last.comparison.ahead, 0);
    assert.equal(last.comparison.average, Math.round(3 * sum / 4));
    assert.equal(last.comparison.rounds[0].farther, 0);
    await env.DB.prepare("UPDATE challenge_attempts SET rounds = json_set(rounds, '$[0].hintCost', 500) WHERE token = ?")
      .bind(added[0].token).run();
    const updated = await request('/current', { token: daily.token });
    assert.deepEqual(updated.comparison.rounds.map((r) => r.hintRate), [25, 0, 0, 0, 0]);
    assert.equal((await request('/current', { token: added[0].token })).comparison.rounds[0].hintRate, 0);
    const perfect = first.rounds.map(({ photo }) => ({ guess: { lat: photo.lat, lon: photo.lon }, pts: 5000, d: 0, hintCost: 0 }));
    await env.DB.prepare('UPDATE challenge_attempts SET rounds = ? WHERE token = ?')
      .bind(JSON.stringify(perfect), added[1].token).run();
    const maximum = (await request('/current', { token: daily.token })).comparison;
    assert.ok(maximum.distribution.at(-1) >= 25);
    for (const stats of maximum.rounds) {
      assert.ok(stats.perfectRate >= 25);
      assert.ok(stats.distribution.at(-1) >= 25);
    }
    await env.DB.prepare('UPDATE challenge_attempts SET expires_at = 0 WHERE token = ?').bind(added[0].token).run();
    await env.DB.prepare('UPDATE challenge_attempts SET photo_ids = ? WHERE token = ?')
      .bind(JSON.stringify([...drawn].reverse()), added[1].token).run();
    await env.DB.prepare("UPDATE challenge_attempts SET game_options = json_set(game_options, '$.date', ?) WHERE token = ?")
      .bind(date, added[2].token).run();
    assert.equal((await request('/current', { token: daily.token })).comparison, undefined);
  });

  const now = Date.now();
  const dates = await env.DB.prepare('SELECT created_at, expires_at FROM challenge_attempts WHERE token = ?').bind(host.token).first();
  assert.ok(dates.created_at <= now && dates.created_at > now - 86400000);
  assert.ok(dates.expires_at > now + 1000 * 365 * 86400000);
  // Une partie créée sous l’ancienne règle expire toujours, et elle seule.
  await env.DB.prepare('UPDATE challenge_attempts SET expires_at = ? WHERE token = ?').bind(now - 1, host.token).run();
  await request('/current', { token: host.token, status: 404 });
  await request('/' + state.shareId, { status: 404 });
  const cleanup = await worker.scheduled({ scheduledTime: new Date(now), cron: '15 3 * * *' });
  assert.equal(cleanup.outcome, 'ok');
  const removed = await env.DB.prepare('SELECT token FROM challenge_attempts WHERE token = ?').bind(host.token).first();
  assert.equal(removed, null);
  await request('/current', { token: friend.token });
});
