import assert from 'node:assert/strict';
import test from 'node:test';
import { describeLink, track } from '../public/assets/clicks.mjs';

const project = 'https://parisgo.eliebrosset.com/';
const game = 'https://parisdle.eliebrosset.com/history/';

test('un lien est décrit par ce qu’il fait, pas par la personne qui clique', () => {
  assert.deepEqual(describeLink('https://parisdle.eliebrosset.com/today/', ' Partie \n du jour ', project), ['Vers Parisdle', 'Partie du jour']);
  assert.deepEqual(describeLink('https://parisgo.eliebrosset.com/#app', 'Paris GO', game), ['Vers Paris GO', 'Paris GO']);
  assert.deepEqual(describeLink('https://github.com/Youplala/parisgo/', 'GitHub', project), ['Lien sortant', 'github.com/Youplala/parisgo']);
  assert.deepEqual(describeLink('mailto:quelquun@example.org', 'Écrire', project), ['E-mail']);
});

test('les paramètres d’un lien ne sont jamais envoyés', () => {
  assert.deepEqual(describeLink('https://www.google.com/maps/search/?api=1&query=48.85,2.35', 'Voir', game), ['Lien sortant', 'www.google.com/maps/search']);
});

test('les pages du même site et les liens invalides ne comptent pas', () => {
  assert.equal(describeLink('/regles/', 'Règles', game), null);
  assert.equal(describeLink('#app', 'App', project), null);
  assert.equal(describeLink('javascript:void 0', 'x', project), null);
  assert.equal(describeLink('http://[', 'x', project), null);
});

test('sans script de mesure, rien ne se passe ; avec lui, seul le détail est transmis', () => {
  assert.doesNotThrow(() => track('Partie commencée', 'Partie libre'));
  const calls = [];
  globalThis.umami = { track: (...args) => calls.push(args) };
  track('Partie commencée', 'Partie libre');
  track('Score partagé');
  delete globalThis.umami;
  assert.deepEqual(calls, [['Partie commencée', { detail: 'Partie libre' }], ['Score partagé', undefined]]);
});
