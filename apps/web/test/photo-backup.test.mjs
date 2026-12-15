import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const configPath = fileURLToPath(new URL('../wrangler.jsonc', import.meta.url));
const api = '/api/challenges';

test('Cloudflare resizes the original when Photon refuses a photo', async (t) => {
  const { createTestHarness } = await import('wrangler');
  const server = createTestHarness({ workers: [{ configPath }] });
  t.after(() => server.close());
  await server.listen();
  await server.getWorker().applyD1Migrations('DB');
  const { photos: [photo], missions: [mission] } = JSON.parse(await readFile(new URL('../public/play/photos.json', import.meta.url)));
  const original = await readFile(new URL('../public/play/parisdle-partage.jpg', import.meta.url));

  const asked = [];
  let photonAnswers = () => new Response('Access has been disabled due to excessive usage.', { status: 429 });
  let originalStatus = 200;
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(input?.url ?? input);
    asked.push(url);
    if (url.hostname === 'i0.wp.com') return photonAnswers();
    return new Response(original, { status: originalStatus, headers: { 'Content-Type': 'image/jpeg' } });
  });

  const started = await (await server.fetch(api, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ invite: null }),
  })).json();
  const headers = { Authorization: 'Bearer ' + started.token };
  const round = await server.fetch(api + '/current/photo?round=1', { headers });
  assert.equal(round.status, 200);
  assert.equal(round.headers.get('Content-Type'), 'image/webp');
  assert.equal(round.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(Buffer.from(await round.arrayBuffer()).subarray(8, 12).toString(), 'WEBP');
  assert.deepEqual(asked.map(({ hostname }) => hostname), ['i0.wp.com', 'opppp.cartes.xyz']);

  for (const side of ['before', 'after']) {
    const revealed = await server.fetch(`${api}/photos/${photo.id}/${side}`);
    assert.equal(revealed.status, 200, side);
    assert.equal(revealed.headers.get('Cross-Origin-Resource-Policy'), 'cross-origin');
    assert.match(revealed.headers.get('Cache-Control'), /^public/);
    await revealed.arrayBuffer();
  }
  assert.equal((await server.fetch(`${api}/photos/unknown/before`)).status, 404);
  assert.equal((await server.fetch(`${api}/photos/${photo.id}/place`)).status, 404);

  asked.length = 0;
  assert.equal((await server.fetch(`${api}/photos/${mission.id}/before`)).status, 502);
  assert.deepEqual(asked.map(({ hostname }) => hostname), ['i0.wp.com'], 'the library is never asked directly');

  // Un joker refusé ne coûte rien.
  const hint = (cost) => server.fetch(api + '/current/hint', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ number: 1, cost }),
  });
  assert.equal((await hint(500)).status, 502);
  const current = await (await server.fetch(api + '/current', { headers })).json();
  assert.equal(current.nextPhoto.hintCost, 0);

  photonAnswers = () => { throw new TypeError('network'); };
  assert.equal((await server.fetch(`${api}/photos/${photo.id}/before`)).status, 200);

  originalStatus = 404;
  const missing = await server.fetch(api + '/current/photo?round=1', { headers });
  assert.equal(missing.status, 502);
  assert.deepEqual(await missing.json(), { error: 'photo_unavailable' });

  asked.length = 0;
  photonAnswers = () => new Response(original, { headers: { 'Content-Type': 'image/jpeg' } });
  const direct = await server.fetch(api + '/current/photo?round=1', { headers });
  assert.equal(direct.headers.get('Content-Type'), 'image/jpeg');
  await direct.arrayBuffer();
  assert.deepEqual(asked.map(({ hostname }) => hostname), ['i0.wp.com']);
});
