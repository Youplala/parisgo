import assert from 'node:assert/strict';
import test from 'node:test';

import {
  acceptsOfficialBridgeMessage,
  acceptsOfficialReceiptMessage,
  isAllowedOfficialNavigation,
  officialPageKind,
  officialContributionId,
  officialReceiptDocument,
  shouldInjectOfficialScripts,
} from '../src/services/official-navigation.ts';

test('le suivi extrait uniquement l’identifiant d’un reçu sur l’origine autorisée', () => {
  assert.equal(officialContributionId('https://opppp.cartes.xyz/map#/fiche/element/1abc-Z_9'), '1abc-Z_9');
  assert.equal(officialContributionId('https://opppp.cartes.xyz/elements/added'), undefined);
  assert.equal(officialContributionId('https://evil.example/map#/fiche/element/1abc'), undefined);
  assert.equal(officialContributionId('https://opppp.cartes.xyz/map#/fiche/element/1abc/other'), undefined);
  assert.equal(officialContributionId('http://127.0.0.1:8791/map#/fiche/element/local-1'), undefined);
  assert.equal(officialContributionId('http://127.0.0.1:8791/map#/fiche/element/local-1', true), 'local-1');
});

test('le mode recette autorise la boucle locale exacte et bloque aussi la production', () => {
  const local = 'http://127.0.0.1:8791/elements/add';
  assert.equal(isAllowedOfficialNavigation(local), false);
  assert.equal(isAllowedOfficialNavigation(local, true), true);
  assert.equal(shouldInjectOfficialScripts(local, true), true);
  assert.equal(acceptsOfficialReceiptMessage('http://127.0.0.1:8791', 'http://127.0.0.1:8791/map', true), true);
  assert.equal(acceptsOfficialReceiptMessage('about:blank', 'about:blank', true), true);
  assert.equal(acceptsOfficialReceiptMessage('', 'about:blank', true), true);
  assert.equal(acceptsOfficialReceiptMessage('about:blank', 'about:blank'), false);
  for (const origin of ['https://opppp.cartes.xyz', 'https://observatoire-photo.paris']) {
    for (const path of ['/elements/add', '/elements/added', '/map#/fiche/element/1abc']) {
      const url = origin + path;
      assert.equal(isAllowedOfficialNavigation(url, true), false, url);
      assert.equal(shouldInjectOfficialScripts(url, true), false, url);
      assert.equal(acceptsOfficialBridgeMessage(url, true), false, url);
      assert.equal(officialReceiptDocument(url, true), undefined, url);
      assert.equal(officialContributionId(url, true), undefined, url);
      assert.equal(acceptsOfficialReceiptMessage(origin, origin + '/map', true), false, url);
      assert.equal(acceptsOfficialReceiptMessage(url, 'about:blank', true), false, url);
      assert.equal(acceptsOfficialReceiptMessage(origin, 'about:blank', true), false, origin);
    }
  }
  assert.equal(isAllowedOfficialNavigation('http://127.0.0.1:8792/elements/add', true), false);
  assert.equal(isAllowedOfficialNavigation('http://127.0.0.1:8791.evil/elements/add', true), false);
});

test('la frontière WebView accepte uniquement le formulaire et sa confirmation exacts', () => {
  assert.equal(officialPageKind('https://opppp.cartes.xyz/elements/add'), 'form');
  assert.equal(officialPageKind('https://opppp.cartes.xyz/elements/add?draft=1'), 'form');
  assert.equal(officialPageKind('https://opppp.cartes.xyz/elements/added'), 'success');
  assert.equal(officialPageKind('about:blank'), 'blank');

  for (const url of [
    'https://evil.opppp.cartes.xyz/elements/add',
    'https://other.cartes.xyz/elements/add',
    'https://opppp.cartes.xyz.evil/elements/add',
    'https://opppp.cartes.xyz/map',
    'https://opppp.cartes.xyz/other',
    'https://opppp.cartes.xyz/elements/add/other',
    'https://opppp.cartes.xyz:443/elements/add',
    'https://opppp.cartes.xyz:8443/elements/add',
    'https://user@opppp.cartes.xyz/elements/add',
    'http://opppp.cartes.xyz/elements/add',
    'ftp://opppp.cartes.xyz/elements/add',
    'javascript:alert(1)',
    'https://evil.observatoire-photo.paris/elements/add',
    'https://observatoire-photo.paris/map',
    'https://observatoire-photo.paris/other',
    'https://observatoire-photo.paris:443/elements/add',
    'https://user@observatoire-photo.paris/elements/add',
    'http://observatoire-photo.paris/elements/add',
  ]) {
    assert.equal(officialPageKind(url), 'untrusted', url);
    assert.equal(isAllowedOfficialNavigation(url), false, url);
    assert.equal(shouldInjectOfficialScripts(url), false, url);
    assert.equal(acceptsOfficialBridgeMessage(url), false, url);
  }
});

test('les scripts et messages natifs restent liés au formulaire de confiance', () => {
  assert.equal(shouldInjectOfficialScripts('https://opppp.cartes.xyz/elements/add'), true);
  assert.equal(acceptsOfficialBridgeMessage('https://opppp.cartes.xyz/elements/add'), true);
  assert.equal(shouldInjectOfficialScripts('https://opppp.cartes.xyz/elements/added'), false);
  assert.equal(acceptsOfficialBridgeMessage('https://opppp.cartes.xyz/elements/added'), false);
  assert.equal(shouldInjectOfficialScripts('about:blank'), false);
  assert.equal(shouldInjectOfficialScripts('about:blank', true), true);
  assert.equal(acceptsOfficialBridgeMessage('about:blank', true), true);
});

test('l’ancien domaine n’autorise plus ni navigation, ni injection, ni bridge, ni reçu', () => {
  for (const path of ['/elements/add', '/elements/added', '/map#/fiche/element/old-receipt']) {
    const url = 'https://observatoire-photo.paris' + path;
    assert.equal(officialPageKind(url), 'untrusted', url);
    assert.equal(isAllowedOfficialNavigation(url), false, url);
    assert.equal(shouldInjectOfficialScripts(url), false, url);
    assert.equal(acceptsOfficialBridgeMessage(url), false, url);
    assert.equal(officialContributionId(url), undefined, url);
    assert.equal(officialReceiptDocument(url), undefined, url);
    assert.equal(acceptsOfficialReceiptMessage(url, 'https://opppp.cartes.xyz/map'), false, url);
  }
});

test('les messages de reçu exigent aussi un document sur l’origine exacte de confiance', () => {
  const documentUrl = 'https://opppp.cartes.xyz/map';
  assert.equal(officialReceiptDocument(documentUrl + '#/fiche/element/new-receipt'), documentUrl);
  assert.equal(acceptsOfficialReceiptMessage('https://opppp.cartes.xyz', documentUrl), true);
  assert.equal(acceptsOfficialReceiptMessage(documentUrl + '#/fiche/element/new-receipt', documentUrl), true);
  for (const origin of [
    'https://observatoire-photo.paris',
    'https://evil.opppp.cartes.xyz',
    'https://other.cartes.xyz',
    'https://opppp.cartes.xyz.evil',
    'https://user@opppp.cartes.xyz',
    'https://opppp.cartes.xyz:443',
    'https://opppp.cartes.xyz:8443',
    'http://opppp.cartes.xyz',
    'ftp://opppp.cartes.xyz',
  ]) {
    const url = origin + '/map#/fiche/element/untrusted';
    assert.equal(officialReceiptDocument(url), undefined, url);
    assert.equal(officialContributionId(url), undefined, url);
    assert.equal(acceptsOfficialReceiptMessage(origin, documentUrl), false, origin);
    assert.equal(acceptsOfficialReceiptMessage(url, documentUrl), false, url);
    assert.equal(acceptsOfficialReceiptMessage(origin, origin + '/map'), false, origin);
  }
  assert.equal(officialReceiptDocument('https://opppp.cartes.xyz/other'), undefined);
  assert.equal(acceptsOfficialReceiptMessage('https://opppp.cartes.xyz', 'https://opppp.cartes.xyz/other'), false);
});
