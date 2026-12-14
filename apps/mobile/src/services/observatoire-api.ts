// Transformation du relevé de l'Observatoire en objets d'écran.
//
// Ce module n'appelle plus l'API amont. Elle est servie sans CDN, sans gzip et en
// `cache-control: private` : l'ouverture coûtait 4,5 Mo, puis jusqu'à dix-huit requêtes de
// détail pour trouver trois reprises à afficher dans le fil.
//
// Les fonctions prennent le relevé en paramètre plutôt que de le lire globalement : c'est ce qui
// permet d'adopter une version téléchargée sans redémarrer l'application.

import type { ImageSource } from 'expo-image';

import {
  archiveLinksOf,
  archiveMetadataOf,
  type Snapshot,
  type SnapshotSquare,
  type SnapshotStation,
} from '@/data/snapshot';
import type { StationDetail, StationSummary } from '@/types/station';
import { contributorKey } from '@/utils/community-stats';
import { archivePhotoKey, buildArchiveRecaptureIndex } from '@/utils/archive-recaptures';

const archiveIndexes = new WeakMap<Snapshot, ReturnType<typeof buildArchiveRecaptureIndex>>();
function archiveIndex(snapshot: Snapshot) {
  let index = archiveIndexes.get(snapshot);
  if (!index) {
    index = buildArchiveRecaptureIndex(snapshot.stations);
    archiveIndexes.set(snapshot, index);
  }
  return index;
}

function linkedArchiveCount(snapshot: Snapshot, square: SnapshotSquare) {
  const index = archiveIndex(snapshot);
  return new Set(archiveLinksOf(snapshot, square).map(archivePhotoKey)
    .filter((key): key is string => Boolean(key && index.has(key)))).size;
}

function imageSource(uri?: string): ImageSource | undefined {
  // Les anciens instantanés pointent vers des uploads désormais en 404. Réparer aussi
  // la copie embarquée et le cache, sans attendre le prochain relevé quotidien.
  const currentUri = uri?.replace(
    /^(https:\/\/(?:i[0-3]\.wp\.com\/)?)observatoire-photo\.paris\/uploads\//,
    '$1opppp.cartes.xyz/uploads/',
  );
  return currentUri ? { uri: currentUri } : undefined;
}

function summaryFromStation(station: SnapshotStation): StationSummary {
  return {
    id: station.id,
    name: station.name,
    arrondissement: station.arrondissement,
    coordinate: station.coordinate,
    kind: station.kind,
    year: station.year,
    approximate: station.approximate,
    source: 'observatoire',
    previewImage: imageSource(station.referenceImage),
    frameCount: station.hasRecapture ? 2 : 1,
  };
}

function summaryFromSquare(square: SnapshotSquare, linkedCount: number): StationSummary {
  return {
    id: square.id,
    name: square.name,
    coordinate: square.coordinate,
    kind: 'archive-1970',
    year: 1970,
    approximate: true,
    source: 'observatoire',
    frameCount: square.photoCount,
    remainingCount: Math.max(0, square.photoCount - linkedCount),
    publishedCount: linkedCount,
    bounds: square.bounds,
  };
}

function detailFromStation(station: SnapshotStation): StationDetail {
  const referenceImage = imageSource(station.referenceImage);
  const recaptureImage = imageSource(station.recaptureImage);
  const images = [referenceImage, recaptureImage].filter(
    (image): image is ImageSource => image !== undefined,
  );

  return {
    ...summaryFromStation(station),
    description: station.description,
    address: station.address,
    author: station.author,
    currentAuthor: station.recaptureAuthor,
    currentDevice: station.recaptureDevice,
    referenceMetadata: station.referenceMetadata,
    recaptureDate: station.recaptureDate,
    dateLabel: station.dateLabel,
    referenceImage,
    recaptureImage,
    images,
    archiveLinks: [],
    archiveMetadata: [],
    officialUrl: station.officialUrl,
    hasRecapture: station.hasRecapture,
    sourceLabel:
      station.kind === 'station-2022'
        ? 'Observatoire · Photo de 2022'
        : 'Observatoire · Fonds 1970',
  };
}

function detailFromSquare(snapshot: Snapshot, square: SnapshotSquare): StationDetail {
  const archiveLinks = archiveLinksOf(snapshot, square);
  const index = archiveIndex(snapshot);
  const archiveRecaptures: Record<string, StationDetail[]> = {};
  for (const link of archiveLinks) {
    const key = archivePhotoKey(link);
    const recaptures = key ? index.get(key) : undefined;
    if (recaptures?.length) archiveRecaptures[link] = recaptures.map(detailFromStation);
  }
  return {
    ...summaryFromSquare(square, linkedArchiveCount(snapshot, square)),
    // Les images ne sont pas embarquées : le résolveur utilise ces permaliens pour demander les
    // aperçus à la visionneuse de la BHVP au moment où la fiche est ouverte.
    images: [],
    archiveLinks,
    archiveRecaptures,
    archiveMetadata: archiveMetadataOf(snapshot, square),
    officialUrl: square.officialUrl,
    hasRecapture: Object.keys(archiveRecaptures).length > 0,
    sourceLabel: 'BHVP · Fonds C’était Paris en 1970',
  };
}

/** Tous les repères : reprises publiées, points de vue 2022 et carrés de 1970. */
export function buildStations(snapshot: Snapshot): StationSummary[] {
  return [
    ...snapshot.stations.map(summaryFromStation),
    ...snapshot.squares.map(square => summaryFromSquare(square, linkedArchiveCount(snapshot, square))),
  ];
}

export function buildStationDetail(snapshot: Snapshot, id: string): StationDetail | undefined {
  const station = snapshot.stations.find((candidate) => candidate.id === id);
  if (station) return detailFromStation(station);

  const square = snapshot.squares.find((candidate) => candidate.id === id);
  return square ? detailFromSquare(snapshot, square) : undefined;
}

/**
 * Points de vue de 2022 encore ouverts à la reconduction. Ce sont les meilleures missions à
 * mettre en avant : leur photo de référence est diffusée par l'Observatoire lui-même, et le
 * règlement prévoit sa réutilisation non commerciale par le CAUE et ses partenaires. Le fonds
 * de 1970, lui, reste sous le droit d'auteur des photographes : on n'y renvoie que par lien.
 */
export function buildOpenMissions(snapshot: Snapshot): StationDetail[] {
  return snapshot.stations
    .filter((station) => station.kind === 'station-2022' && Boolean(station.referenceImage))
    .map(detailFromStation);
}

/** Reprises publiées à mettre en avant dans le fil, celles qui ont bien les deux vues. */
export function buildPublishedSubmissions(snapshot: Snapshot, limit = 3): StationDetail[] {
  return snapshot.stations
    .filter(
      (station) => station.hasRecapture && station.referenceImage && station.recaptureImage,
    )
    .sort(
      (left, right) =>
        (right.recaptureDate ?? '').localeCompare(left.recaptureDate ?? '') ||
        left.id.localeCompare(right.id),
    )
    .slice(0, limit)
    .map(detailFromStation);
}

export function buildContributorSubmissions(
  snapshot: Snapshot,
  contributorName: string,
): StationDetail[] {
  const key = contributorKey(contributorName);

  return snapshot.stations
    .filter(
      (station) =>
        station.hasRecapture &&
        station.referenceImage &&
        station.recaptureImage &&
        station.recaptureAuthor &&
        contributorKey(station.recaptureAuthor) === key,
    )
    .sort((left, right) =>
      (right.recaptureDate ?? '').localeCompare(left.recaptureDate ?? ''),
    )
    .map(detailFromStation);
}

/** Mission la plus proche du point donné, à défaut la première. */
export function nearestMission(
  missions: StationDetail[],
  near?: { latitude: number; longitude: number },
) {
  if (!near) return missions[0];

  let closest = missions[0];
  let smallest = Infinity;

  for (const mission of missions) {
    const dy = mission.coordinate.latitude - near.latitude;
    const dx = mission.coordinate.longitude - near.longitude;
    const distance = dy * dy + dx * dx;
    if (distance < smallest) {
      smallest = distance;
      closest = mission;
    }
  }

  return closest;
}
