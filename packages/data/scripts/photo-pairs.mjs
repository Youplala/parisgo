// Deux paires vérifiées sans référence BHVP dans le nom des fichiers.
// L'exception expire dès qu'une photo change ou que la source rétablit l'ordre.
const reversedPairs = new Map([
  ['1VV', ['1970-1785936487293-img-20260805-152154.jpg', '2026-1785936487293-rue-des-plantes.jpg']],
  ['1X9', ['1970-1786097273375-img-20260807-105228.jpg', '2026-1786097273379-3-bis-rue-boyer-barret.jpg']],
]);

// Une vue peut appartenir à deux carrés. Cet index sert aussi au décompte des archives.
export function archiveViewIds(squares, fonds) {
  const ids = new Set();
  for (const square of squares) {
    for (const [index, document, views] of square.refs) {
      const prefix = `${fonds[index]}-${document}-v`.toLowerCase();
      const list = Array.isArray(views) ? views : Array.from({ length: views }, (_, i) => i + 1);
      for (const view of list) ids.add(prefix + String(view).padStart(4, '0'));
    }
  }
  return ids;
}

// Le formulaire ajoute parfois le mauvais millésime. Une reprise peut aussi reprendre
// la cote dans son nom (…-v0003-2026.jpg). Seul un nom d'archive complet fait foi.
const uploadPrefix = /^(?:(?:1970|2026)-\d{13}-)+/;
const archiveFile = /^ark-73873-(frcgmnov-751045102-la[a-j]-[ab]\d+-v\d{4})(?:-1)?\.jpe?g$/i;
const archiveHint = /ark-73873-|frcgmnov-751045102-|[ab]\d+v\d+/i;
const filename = (url) => new URL(url).pathname.split('/').at(-1);

/** URL déjà filtrées par deliveryImageUrls. Les stations de 2022 n'ont pas d'index BHVP. */
export function selectStationImages(id, images, archiveViews) {
  const referenceImage = images[0];
  const recaptureImage = images.length > 1 ? images.at(-1) : undefined;
  const pair = { referenceImage, recaptureImage };
  if (!archiveViews || !recaptureImage) return pair;

  const names = images.map(filename);
  const first = names[0];
  const last = names.at(-1);
  const original = last.replace(uploadPrefix, '').match(archiveFile);
  const knownArchive = original && archiveViews.has(original[1].toLowerCase());
  const verified = reversedPairs.get(id);
  if (images.length === 2 && verified && first === verified[1] && last === verified[0]) return pair;
  if (images.length === 2 && (
    (knownArchive && !archiveHint.test(first)) ||
    (verified && first === verified[0] && last === verified[1])
  )) {
    return { referenceImage: recaptureImage, recaptureImage: referenceImage };
  }

  // Plusieurs dépôts, doublon apparent ou date de prise de vue récente : signaler
  // les indices contradictoires sans modifier la paire sur une simple supposition.
  const recent = /^2026-|(?:^|[-_])202[56]\d{4}[-_]\d{6}/i.test(first);
  const duplicate = first.replace(uploadPrefix, '') === last.replace(uploadPrefix, '');
  const misplaced = !archiveHint.test(first) && (recent || names.slice(1).some((name) => archiveHint.test(name)));
  if (duplicate || misplaced || original) {
    return { ...pair, needsReview: true };
  }
  return pair;
}
