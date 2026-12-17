import assert from 'node:assert/strict';
import test from 'node:test';

import { archiveViewIds, selectStationImages } from '../scripts/photo-pairs.mjs';

const image = (name) => `https://i0.wp.com/opppp.cartes.xyz/uploads/opppp/images/elements/${name}?ssl=1`;
const views = archiveViewIds([
  { refs: [[0, 'B1455311', 3]] },
  { refs: [[0, 'B1455311', [3, 5]]] },
], ['FRCGMNOV-751045102-LAA']);
const ark = 'ark-73873-frcgmnov-751045102-laa-b1455311-v0003';
const archive = image(`${ark}-1.jpg`);
const recent = image('1970-1781191489962-capture-decran-2026-06-11-a-17-15-38.png');

test('the archive index deduplicates overlapping squares and respects gaps in the view numbers', () => {
  assert.equal(views.size, 4);
  assert.ok(views.has('frcgmnov-751045102-laa-b1455311-v0005'));
  assert.ok(!views.has('frcgmnov-751045102-laa-b1455311-v0004'));
});

test('the 17 December daily photo uses the registered BHVP view in either source order', () => {
  const expected = { referenceImage: archive, recaptureImage: recent };
  assert.deepEqual(selectStationImages('1Au', [recent, archive], views), expected);
  assert.deepEqual(selectStationImages('1Au', [archive, recent], views), expected);
  const mislabeled = image(`2026-1791728258946-${ark}.jpg`);
  assert.deepEqual(selectStationImages('other', [recent, mislabeled], views), {
    referenceImage: mislabeled, recaptureImage: recent,
  });
});

test('a date, an unknown view or a recapture named after an archive cannot trigger a swap', () => {
  for (const other of [image('2026-street.jpg'), image(`${ark}-2026.jpg`), image(ark.replace('0003', '0004') + '.jpg')]) {
    const dated = image('1970-1785936487293-img-20260805-152154.jpg');
    assert.deepEqual(selectStationImages('other', [dated, other], views), {
      referenceImage: dated, recaptureImage: other, needsReview: true,
    });
  }
  const first = image('1970-b1455311v0005.jpg');
  assert.deepEqual(selectStationImages('other', [first, archive], views), {
    referenceImage: first, recaptureImage: archive, needsReview: true,
  });
});

test('manual corrections match the station and both exact filenames, and expire after a replacement', () => {
  for (const [id, now, then] of [
    ['1VV', image('1970-1785936487293-img-20260805-152154.jpg'), image('2026-1785936487293-rue-des-plantes.jpg')],
    ['1X9', image('1970-1786097273375-img-20260807-105228.jpg'), image('2026-1786097273379-3-bis-rue-boyer-barret.jpg')],
  ]) {
    const expected = { referenceImage: then, recaptureImage: now };
    assert.deepEqual(selectStationImages(id, [now, then], views), expected);
    assert.deepEqual(selectStationImages(id, [then, now], views), expected);
    assert.equal(selectStationImages('other', [now, then], views).referenceImage, now);
    assert.equal(selectStationImages(id, [now, image('new.jpg')], views).referenceImage, now);
    assert.equal(selectStationImages(id, [image('new.jpg'), then], views).referenceImage, image('new.jpg'));
  }
});

test('ambiguous submissions retain the first and last image and are flagged for review', () => {
  const last = image('2026-1781191489962-latest.jpg');
  assert.deepEqual(selectStationImages('multi', [recent, archive, last], views), {
    referenceImage: recent, recaptureImage: last, needsReview: true,
  });
  assert.ok(selectStationImages('dupe', [
    image('1970-1785930835801-img-6597.JPG'), image('1970-1785943156282-img-6597.JPG'),
  ], views).needsReview);
});

test('2022 stations and missing images keep their original interpretation', () => {
  assert.deepEqual(selectStationImages('2022', [recent, archive]), { referenceImage: recent, recaptureImage: archive });
  assert.deepEqual(selectStationImages('one', [archive], views), { referenceImage: archive, recaptureImage: undefined });
  assert.deepEqual(selectStationImages('none', [], views), { referenceImage: undefined, recaptureImage: undefined });
});
