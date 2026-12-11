import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const game = readFileSync(new URL('../public/play/game.js', import.meta.url), 'utf8');
const expression = game.match(/^  const imageUrl = (.+);$/m)[1];
const imageUrl = runInNewContext(expression, { imagePrefix: 'https://i0.wp.com/' });

test('game images use the working Observatoire upload host, not a warm Photon cache', () => {
  const file = 'uploads/opppp/images/elements/1970-1784999648987-ark-73873-frcgmnov-751045102-lai-a1461832-v0024.jpg';
  assert.equal(imageUrl('observatoire-photo.paris/' + file, 1200), 'https://i0.wp.com/opppp.cartes.xyz/' + file + '?ssl=1&w=1200');
  const contemporary = 'uploads/opppp/images/elements/reprise-photo.png';
  assert.equal(imageUrl('observatoire-photo.paris/' + contemporary, 700), 'https://i0.wp.com/opppp.cartes.xyz/' + contemporary + '?ssl=1&w=700');
});

test('archive and already working upload URLs keep their original path and width', () => {
  for (const source of [
    'bibliotheques-specialisees.paris.fr/in/dz/thumb/512/ab8/281/fe7/BHVP_PH_2DP_012_0125_01_001.jpg',
    'opppp.cartes.xyz/uploads/opppp/images/elements/photo.jpg',
  ]) assert.equal(imageUrl(source, 1600), 'https://i0.wp.com/' + source + '?ssl=1&w=1600');
});
