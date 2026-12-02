import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { createOfficialSubmissionFixtureServer } from '../scripts/official-submission-fixture-server.mjs';
import { buildOfficialReceiptScript, buildOfficialSubmissionLifecycleScript } from '../src/services/official-submission-lifecycle.ts';

test('le retour HTTP de la fixture fournit un reçu exploitable après réécriture du fragment', async () => {
  const server = createOfficialSubmissionFixtureServer({ responseDelayMs: 0 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const body = new FormData();
    for (const kind of ['reference', 'current']) body.append(kind, new Blob(['fixture']), `${kind}.png`);
    const redirect = await fetch(`${origin}/elements/add?scenario=success`, { method: 'POST', body, redirect: 'manual' });
    assert.equal(redirect.status, 303);
    const path = redirect.headers.get('Location');
    assert.equal(path, '/map#/fiche/element/local-1');
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    const { window, document } = parseHTML(await response.text());
    const messages = [];
    window.location = new URL(origin + path);
    const history = { replaceState(_state, _unused, hash) { window.location.hash = hash; } };
    Function('location', 'history', document.querySelector('script').textContent)(window.location, history);
    assert.equal(window.location.hash, '#/fiche/Photo-de-recette/local-1/@48.85,2.35,15z');
    window.ReactNativeWebView = { postMessage: value => messages.push(JSON.parse(value)) };
    class Observer { observe() {} disconnect() {} }
    Function('window', 'document', 'MutationObserver', buildOfficialReceiptScript(`${origin}/map`, 1))(window, document, Observer);
    assert.deepEqual(messages, [{ type: 'success', attemptId: 1 }]);
  } finally { await new Promise(resolve => server.close(resolve)); }
});

test('HTTP 500 avec formulaire : aucun deuxième POST avant reprise explicite, login jamais envoyé', async () => {
  const server = createOfficialSubmissionFixtureServer({ responseDelayMs: 0 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const pending = [];
  const page = (html, id, unresolved) => {
    const { document } = parseHTML(html);
    assert.ok(document.querySelector('form#fixture-form'));
    assert.ok(document.querySelector('form[name="login"]'));
    const window = {
      HTMLFormElement: { prototype: { submit() {
        const path = this.getAttribute('action');
        const body = new FormData();
        body.set('element[geo][latitude]', '48.857');
        body.set('element[geo][longitude]', '2.349');
        pending.push(fetch(origin + path, { method: 'POST', body }));
      } } },
      addEventListener() {}, ReactNativeWebView: { postMessage() {} },
    };
    const form = document.querySelector('#fixture-form');
    form.setAttribute('action', '/elements/add?scenario=http500');
    Function('window', 'document', buildOfficialSubmissionLifecycleScript(id, unresolved))(window, document);
    return () => document.querySelectorAll('form').forEach(candidate => window.HTMLFormElement.prototype.submit.call(candidate));
  };
  try {
    const html = await (await fetch(origin + '/elements/add?scenario=http500')).text();
    const first = page(html, 'first', false);
    first(); first();
    assert.equal(pending.length, 1);
    const response = await pending[0];
    assert.equal(response.status, 500);
    const errorHtml = await response.text();
    assert.match(errorHtml, /Erreur 500 simulée/);
    const after500 = page(errorHtml, 'after500', true);
    after500(); after500();
    assert.equal(pending.length, 1);
    let stats = await (await fetch(origin + '/__stats')).json();
    assert.equal(stats.submissions.length, 1);
    assert.deepEqual(stats.unexpectedWrites, []);
    // Un nouveau document déverrouillé n'est fourni par le natif qu'après confirmation humaine.
    page(errorHtml, 'confirmed-retry', false)();
    assert.equal(pending.length, 2);
    await pending[1];
    stats = await (await fetch(origin + '/__stats')).json();
    assert.equal(stats.submissions.length, 2);
    assert.deepEqual(stats.unexpectedWrites, []);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
