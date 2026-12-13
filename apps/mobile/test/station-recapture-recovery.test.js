import React from 'react';
import { act, create } from 'react-test-renderer';
import { FlatList, Linking, Text } from 'react-native';

const mockArchives = [1, 2, 3].map((n) => ({
  uri: `https://example.test/1970-${n}.jpg`, archiveLink: `ark:/frame-${n}`,
}));
const mockRecapture = (n, author) => ({
  id: `reprise-${n}`, currentAuthor: author, recaptureDate: '2026-09-14',
  recaptureImage: { uri: `https://example.test/2026-${n}.jpg` },
});
const mockDetail = {
  id: 'francois-miron', kind: 'archive-1970', name: 'Rue François Miron', year: 1970,
  coordinate: { latitude: 48.85, longitude: 2.35 }, images: [],
  archiveLinks: mockArchives.map((image) => image.archiveLink),
  archiveMetadata: [],
  archiveRecaptures: {
    'ark:/frame-1': [mockRecapture(1, 'Alexandre H')],
    'ark:/frame-2': [mockRecapture(2, 'Camille Dupont')],
  },
  hasRecapture: false, officialUrl: 'https://example.test/source', sourceLabel: 'BHVP',
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'francois-miron' }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@/hooks/use-station-detail', () => ({
  useStationDetail: () => ({ detail: mockDetail, summary: undefined, loading: false }),
}));
jest.mock('@/hooks/use-bhvp-images', () => ({
  useBhvpImages: () => ({ images: mockArchives, loading: false }),
}));
jest.mock('@/hooks/use-place-name', () => ({ usePlaceName: () => (_id, name) => name }));
jest.mock('@/hooks/use-comparison-share', () => ({
  useComparisonShare: () => ({ card: null, sharing: false, share: jest.fn() }),
}));
jest.mock('react-native-maps', () => {
  const { View: MockView } = require('react-native');
  const Stub = (props) => <MockView>{props.children}</MockView>;
  return { __esModule: true, default: Stub, Circle: Stub, Marker: Stub, Polygon: Stub };
});
jest.mock('react-native-safe-area-context', () => {
  const { View: MockView } = require('react-native');
  return {
    SafeAreaView: (props) => <MockView {...props} />,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});
jest.mock('@/components/before-after-slider', () => ({ BeforeAfterSlider: () => null }));
jest.mock('@/components/photo-viewer', () => ({ PhotoViewer: () => null }));
jest.mock('@/components/paris-go-badge', () => ({ ParisGoBadge: () => null }));
jest.mock('@/components/glass-action-dock', () => ({ GlassActionDock: () => null }));
jest.mock('@/components/photo-facts', () => ({ ArchiveFacts: () => null, RecaptureFacts: () => null }));

const { StationScreen } = require('@/screens/station');
let renderer;
afterEach(async () => {
  if (renderer) await act(async () => renderer.unmount());
  jest.restoreAllMocks();
});

const texts = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));
const tab = (year) => renderer.root.findAll((node) => node.props.accessibilityRole === 'tab'
  && node.props.accessibilityLabel === (year === 1970 ? 'Voir la photo de 1970' : `Voir la photo refaite en ${year}`)
  && typeof node.props.onPress === 'function')[0];
const heroPhotos = () => renderer.root.findAll((node) => node.props.transition === 220
  && node.props.source?.uri && typeof node.props.onError === 'function');
const photo = (uri) => heroPhotos().find((node) => node.props.source.uri === uri);
const retry = () => renderer.root.findAll((node) => node.props.accessibilityRole === 'button'
  && typeof node.props.onPress === 'function'
  && node.findAllByType(Text).some((text) => text.props.children === 'Réessayer'))[0];
const pressTab = async (year) => act(async () => tab(year).props.onPress());
const swipeTo = async (index) => {
  const pager = renderer.root.findByType(FlatList);
  const { length: width } = pager.props.getItemLayout(null, 0);
  await act(async () => pager.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: index * width } } }));
};
const selectFrame = async (number, done = true) => {
  const label = `Voir la photo ${number} du secteur, ${done ? 'déjà refaite' : 'aucune reprise identifiée'}`;
  const frame = renderer.root.findAll((node) => node.props.accessibilityLabel === label
    && typeof node.props.onPress === 'function')[0];
  await act(async () => frame.props.onPress());
};

it('garde 2026 et Refaite après une erreur, propose de réessayer et laisse revenir à 1970', async () => {
  jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await act(async () => { renderer = create(<StationScreen />); });
  expect(tab(1970).props.accessibilityState.selected).toBe(true);
  expect(photo(mockArchives[0].uri)).toBeDefined();
  expect(texts()).toEqual(expect.arrayContaining(['Refaite', 'Alexandre H.', 'septembre 2026']));

  await pressTab(2026);
  const uri = mockDetail.archiveRecaptures['ark:/frame-1'][0].recaptureImage.uri;
  const firstAttempt = photo(uri);
  expect(firstAttempt).toBeDefined();
  expect(photo(mockArchives[0].uri)).toBeUndefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  const source = renderer.root.findAll((node) =>
    node.props.accessibilityLabel === 'Ouvrir la source de cette photo'
    && typeof node.props.onPress === 'function')[0];
  await act(async () => source.props.onPress());
  expect(openURL).toHaveBeenCalledWith('ark:/frame-1');

  await act(async () => firstAttempt.props.onError({ error: 'HTTP 404' }));
  // Before the repair, onError removes both tabs and silently renders the 1970 source.
  expect(tab(2026)).toBeDefined();
  expect(tab(1970)).toBeDefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  expect(tab(1970).props.accessibilityState.selected).toBe(false);
  expect(photo(mockArchives[0].uri)).toBeUndefined();
  expect(texts()).toContain('La photo refaite n’a pas pu charger.');
  expect(texts()).toContain('Refaite');
  expect(texts()).not.toContain('À retrouver');
  expect(retry()).toBeDefined();

  await act(async () => retry().props.onPress());
  const nextAttempt = photo(uri);
  expect(nextAttempt).toBeDefined();
  expect(nextAttempt).not.toBe(firstAttempt);
  expect(texts()).not.toContain('La photo refaite n’a pas pu charger.');
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  // Recovery can fail again without losing either era; 1970 remains an explicit choice.
  await act(async () => nextAttempt.props.onError({ error: 'offline' }));
  expect(retry()).toBeDefined();
  await pressTab(1970);
  expect(photo(mockArchives[0].uri)).toBeDefined();
  expect(tab(1970).props.accessibilityState.selected).toBe(true);
  expect(texts()).not.toContain('La photo refaite n’a pas pu charger.');
  await pressTab(2026);
  expect(texts()).toContain('La photo refaite n’a pas pu charger.');
});

it('une erreur tardive de la première vue ne change pas la seconde vue sélectionnée', async () => {
  await act(async () => { renderer = create(<StationScreen />); });
  await pressTab(2026);
  const firstUri = mockDetail.archiveRecaptures['ark:/frame-1'][0].recaptureImage.uri;
  const secondUri = mockDetail.archiveRecaptures['ark:/frame-2'][0].recaptureImage.uri;
  const lateError = photo(firstUri).props.onError;
  await swipeTo(1);
  const secondAttempt = photo(secondUri);
  expect(texts()).toEqual(expect.arrayContaining(['Rue François Miron · Photo 2', 'Camille D.', 'Refaite']));
  await act(async () => lateError({ error: 'late network failure' }));
  expect(photo(secondUri)).toBe(secondAttempt);
  expect(photo(mockArchives[1].uri)).toBeUndefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  expect(tab(1970).props.accessibilityState.selected).toBe(false);
  expect(texts()).toContain('Rue François Miron · Photo 2');
  expect(texts()).not.toContain('À retrouver');

  // The failure belongs to frame 1, not to whichever frame was selected when it arrived.
  await selectFrame(1);
  expect(texts()).toContain('Rue François Miron · Photo 1');
  expect(photo(firstUri)).toBeUndefined();
  expect(retry()).toBeDefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  await pressTab(1970);
  expect(photo(mockArchives[0].uri)).toBeDefined();
  expect(texts()).not.toContain('La photo refaite n’a pas pu charger.');

  // A genuinely unrecreated frame still uses the original, without an invented 2026 tab.
  await pressTab(2026);
  await selectFrame(3, false);
  expect(texts()).toContain('Rue François Miron · Photo 3');
  expect(texts()).toContain('À retrouver');
  expect(tab(2026)).toBeUndefined();
  expect(photo(mockArchives[2].uri)).toBeDefined();
  await selectFrame(2);
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  expect(photo(secondUri)).toBeDefined();
});

it('réessaie seulement la reprise en échec demandée, sans effacer l’erreur d’une autre vue', async () => {
  await act(async () => { renderer = create(<StationScreen />); });
  await pressTab(2026);
  const firstUri = mockDetail.archiveRecaptures['ark:/frame-1'][0].recaptureImage.uri;
  const secondUri = mockDetail.archiveRecaptures['ark:/frame-2'][0].recaptureImage.uri;
  await act(async () => photo(firstUri).props.onError());
  await act(async () => retry().props.onPress());
  const reloadedFirst = photo(firstUri);
  await swipeTo(1);
  await act(async () => photo(secondUri).props.onError());
  expect(photo(firstUri)).toBe(reloadedFirst);
  expect(photo(secondUri)).toBeUndefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  expect(texts()).toContain('Refaite');

  await selectFrame(1);
  await act(async () => photo(firstUri).props.onError());
  // Both pages are mounted by FlatList; retry the first page's visible action.
  await act(async () => retry().props.onPress());
  expect(photo(firstUri)).toBeDefined();
  expect(photo(firstUri)).not.toBe(reloadedFirst);
  expect(photo(secondUri)).toBeUndefined();
  await selectFrame(2);
  expect(retry()).toBeDefined();
  expect(photo(mockArchives[1].uri)).toBeUndefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
});

it('une erreur sur la source 1970 ne rend pas sa reprise indisponible', async () => {
  await act(async () => { renderer = create(<StationScreen />); });
  const staleArchiveError = photo(mockArchives[0].uri).props.onError;
  await act(async () => staleArchiveError());
  await pressTab(2026);
  await act(async () => staleArchiveError());
  const uri = mockDetail.archiveRecaptures['ark:/frame-1'][0].recaptureImage.uri;
  expect(photo(uri)).toBeDefined();
  expect(tab(2026).props.accessibilityState.selected).toBe(true);
  expect(texts()).not.toContain('La photo refaite n’a pas pu charger.');
  expect(retry()).toBeUndefined();
});
