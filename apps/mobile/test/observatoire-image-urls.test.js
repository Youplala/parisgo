import { buildStationDetail, buildStations, buildPublishedSubmissions } from '@/services/observatoire-api';

const path = '/uploads/opppp/images/elements/2026-1788457965785-dscf0014.jpg';
const legacy = `https://i0.wp.com/observatoire-photo.paris${path}?ssl=1`;
const canonical = `https://i0.wp.com/opppp.cartes.xyz${path}?ssl=1`;
const station = {
  id: '1l5', name: '40 rue François Miron', kind: 'recapture-1970', year: 1970,
  coordinate: { latitude: 48.855, longitude: 2.357 },
  referenceImage: legacy, recaptureImage: legacy, hasRecapture: true,
};
const snapshot = { stations: [station], squares: [] };

it('répare les images des instantanés embarqués et téléchargés, y compris les aperçus et le fil', () => {
  const detail = buildStationDetail(snapshot, station.id);
  expect(detail.referenceImage.uri).toBe(canonical);
  expect(detail.recaptureImage.uri).toBe(canonical);
  expect(detail.images.map(image => image.uri)).toEqual([canonical, canonical]);
  expect(buildStations(snapshot)[0].previewImage.uri).toBe(canonical);
  expect(buildPublishedSubmissions(snapshot)[0].recaptureImage.uri).toBe(canonical);
  expect(snapshot.stations[0].recaptureImage).toBe(legacy);
});

it.each([
  [`https://observatoire-photo.paris${path}`, `https://opppp.cartes.xyz${path}`],
  [legacy, canonical],
  [`https://i1.wp.com/observatoire-photo.paris${path}?ssl=1&w=1200`, `https://i1.wp.com/opppp.cartes.xyz${path}?ssl=1&w=1200`],
  [canonical, canonical],
  ['https://bibliotheques-specialisees.paris.fr/ark:/73873/pf00001', 'https://bibliotheques-specialisees.paris.fr/ark:/73873/pf00001'],
  ['https://observatoire-photo.paris/map#/fiche/1l5', 'https://observatoire-photo.paris/map#/fiche/1l5'],
  ['https://observatoire-photo.paris.evil.test/uploads/photo.jpg', 'https://observatoire-photo.paris.evil.test/uploads/photo.jpg'],
  ['https://example.test/observatoire-photo.paris/uploads/photo.jpg', 'https://example.test/observatoire-photo.paris/uploads/photo.jpg'],
])('ne réécrit que l’hôte exact des anciennes images : %s', (source, expected) => {
  const data = { ...snapshot, stations: [{ ...station, recaptureImage: source }] };
  expect(buildStationDetail(data, station.id).recaptureImage.uri).toBe(expected);
});

it('préserve le nom de fichier encodé et les paramètres sans toucher aux autres sources', () => {
  const source = 'https://i0.wp.com/observatoire-photo.paris/uploads/opppp/images/elements/photo%20%231.jpg?ssl=1&w=1200';
  const data = { ...snapshot, stations: [{ ...station, recaptureImage: source }] };
  expect(buildStationDetail(data, station.id).recaptureImage.uri).toBe(source.replace('/observatoire-photo.paris/', '/opppp.cartes.xyz/'));
});
