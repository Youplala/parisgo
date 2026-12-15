// App Review 5.1.1(iv) : un message affiché avant une demande système mène toujours à cette demande.
import React from 'react';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, create } from 'react-test-renderer';
import { FlatList, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

const mockLocate = jest.fn();
const mockPreference = jest.fn(async () => true);
const mockRequestCamera = jest.fn();
const mockRefreshCamera = jest.fn();
let mockCamera;
let mockParams;
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(), notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('@/hooks/use-user-location', () => ({ useUserLocation: () => ({ locate: mockLocate, loading: false }) }));
jest.mock('@/providers/stations-provider', () => ({ useStations: () => ({ publishedSubmissions: [] }) }));
jest.mock('@/services/location-preference', () => ({ trySetLocationPreference: (...args) => mockPreference(...args) }));
jest.mock('@/services/onboarding', () => ({ completeOnboarding: async () => {}, LOCATION_PRIVACY_COPY: '' }));
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [mockCamera, mockRequestCamera, mockRefreshCamera],
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), setParams: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-router/react-navigation', () => ({ useIsFocused: () => true }));
jest.mock('@/services/photo-import-session', () => ({ photoImportSession: {
  start: jest.fn(), dismissRecovery: async () => {},
} }));
jest.mock('@/hooks/use-photo-import-session', () => ({ usePhotoImportSession: () => ({ phase: 'idle' }) }));
jest.mock('@/hooks/use-station-detail', () => ({ useStationDetail: () => ({ detail: {
  name: 'Mission synthétique', kind: 'observatoire', images: [{ uri: 'https://example.test/archive.jpg' }],
} }) }));
jest.mock('@/hooks/use-bhvp-images', () => ({ useBhvpImages: () => ({ images: [], loading: false }) }));
jest.mock('@/hooks/use-camera-lenses', () => ({ useCameraLenses: () => ({ lenses: [], activeLabel: '1×', onAvailableLensesChanged: jest.fn() }) }));
jest.mock('@/hooks/use-image-aspect-ratio', () => ({ useImageAspectRatio: () => ({ aspectRatio: 1.5 }) }));
const { OnboardingScreen } = require('@/screens/onboarding');
const { AlignmentScreen } = require('@/screens/alignment');

let renderer;
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: '13n', frame: '0' };
  mockCamera = null;
});
afterEach(async () => { await act(async () => renderer.unmount()); });
const labels = () => renderer.root.findAllByType(Text).map((node) => [].concat(node.props.children).join(''));
const button = (label) => renderer.root.findAll((node) => typeof node.props.onPress === 'function'
  && (node.props.accessibilityLabel === label
    || node.findAllByType(Text).some((text) => text.props.children === label)))[0];
const open = async (screen) => {
  await act(async () => { renderer = create(<GestureHandlerRootView>{screen}</GestureHandlerRootView>); });
};

it.each([
  ['accord', { latitude: 48.88, longitude: 2.3 }, ['nearby']],
  ['refus', undefined, ['nearby', 'manual']],
])('la dernière page de l’accueil passe toujours par la demande de localisation (%s)', async (_, found, preferences) => {
  mockLocate.mockResolvedValue(found);
  const onComplete = jest.fn();
  await open(<OnboardingScreen onComplete={onComplete} />);
  renderer.root.findByType(FlatList).instance.scrollToIndex = jest.fn();
  await act(async () => button('Passer la présentation').props.onPress());

  expect(button('Passer la présentation')).toBeUndefined();
  expect(labels().join(' ')).not.toMatch(/sans localisation|Activer la localisation/);
  expect(onComplete).not.toHaveBeenCalled();

  await act(async () => button('Continuer').props.onPress());
  expect(mockLocate).toHaveBeenCalledTimes(1);
  expect(mockPreference.mock.calls.map(([value]) => value)).toEqual(preferences);
  expect(onComplete).toHaveBeenCalledTimes(1);
});

it('le viseur ouvre directement la première demande de caméra', async () => {
  mockRefreshCamera.mockResolvedValue({ status: 'undetermined', granted: false, canAskAgain: true });
  mockRequestCamera.mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true });
  await open(<AlignmentScreen />);
  expect(mockRequestCamera).toHaveBeenCalledTimes(1);
  expect(button('Continuer')).toBeUndefined();
});

it('après un refus, le viseur ne redemande rien et propose les Réglages ou l’import', async () => {
  mockCamera = { status: 'denied', granted: false, canAskAgain: false };
  mockRefreshCamera.mockResolvedValue(mockCamera);
  await open(<AlignmentScreen />);
  expect(mockRequestCamera).not.toHaveBeenCalled();
  expect(button('Ouvrir les Réglages')).toBeDefined();
  expect(button('Importer une photo déjà prise')).toBeDefined();
});

it('la reprise d’un import interrompu ne déclenche pas la demande de caméra', async () => {
  mockParams = { id: '13n', frame: '0', importStatus: 'interrupted', importSource: 'files' };
  mockRefreshCamera.mockResolvedValue({ status: 'undetermined', granted: false, canAskAgain: true });
  mockRequestCamera.mockResolvedValue({ status: 'granted', granted: true, canAskAgain: true });
  await open(<AlignmentScreen />);
  expect(mockRequestCamera).not.toHaveBeenCalled();
  await act(async () => button('Continuer sans importer').props.onPress());
  expect(mockRequestCamera).toHaveBeenCalledTimes(1);
});
