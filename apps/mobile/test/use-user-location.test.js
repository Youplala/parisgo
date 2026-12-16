import React, { useEffect } from 'react';
import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import { act, create } from 'react-test-renderer';
import * as Location from 'expo-location';

import { useUserLocation } from '@/hooks/use-user-location';
import { acquirePosition } from '@/services/current-position';
import { shouldAutoLocate } from '@/services/location-preference';
import { PARIS_CENTER } from '@/data/archive';
import { classifyLocationContext } from '@/services/location-context';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}));
jest.mock('@/services/current-position', () => ({ acquirePosition: jest.fn() }));
jest.mock('@/services/location-preference', () => ({ shouldAutoLocate: jest.fn() }));

let current;
let renderer;
let peers;
function Probe({ autoLocate = false, id = 'home' }) {
  const location = useUserLocation({ autoLocate });
  useEffect(() => {
    if (id === 'home') current = location;
    peers[id] = location;
  }, [id, location]);
  return null;
}

beforeEach(async () => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  peers = {};
  shouldAutoLocate.mockResolvedValue(false);
  Location.requestForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false });
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.getLastKnownPositionAsync.mockResolvedValue(null);
  acquirePosition.mockImplementation(() => new Promise(() => {}));
  await act(async () => { renderer = create(<Probe />); });
});
afterEach(async () => {
  await act(async () => { renderer.unmount(); });
  jest.clearAllMocks();
  jest.useRealTimers();
});

it('utilise une position récente sans attendre une nouvelle acquisition GPS', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: coordinate });
  let result;
  await act(async () => { void current.locate().then((value) => { result = value; }); });
  expect(current.loading).toBe(false);
  expect(current.isPrecise).toBe(true);
  expect(current.coordinate).toEqual(coordinate);
  expect(result).toEqual(coordinate);
  expect(Location.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 60000, requiredAccuracy: 100 });
  expect(acquirePosition).not.toHaveBeenCalled();
});

it.each([true, false])('une préférence automatique tardive (%s) ne remplace pas une demande manuelle', async (enabled) => {
  let resolvePreference;
  shouldAutoLocate.mockImplementationOnce(() => new Promise((resolve) => { resolvePreference = resolve; }));
  await act(async () => { renderer.update(<Probe autoLocate />); });
  await act(async () => { void current.locate(); });
  expect(current.loading).toBe(true);
  await act(async () => { resolvePreference(enabled); });
  expect(current.loading).toBe(true);
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  await act(async () => { await jest.advanceTimersByTimeAsync(12000); });
});

it('une préférence automatique tardive ne relance pas une demande manuelle réussie', async () => {
  let resolvePreference;
  shouldAutoLocate.mockImplementationOnce(() => new Promise((resolve) => { resolvePreference = resolve; }));
  await act(async () => { renderer.update(<Probe autoLocate />); });
  acquirePosition.mockResolvedValueOnce({ coords: { latitude: 48.88, longitude: 2.3 } });
  await act(async () => { await current.locate(); });
  await act(async () => { resolvePreference(true); });
  expect(current.loading).toBe(false);
  expect(current.isPrecise).toBe(true);
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
});

it('localise automatiquement après le cycle montage/nettoyage de StrictMode', async () => {
  shouldAutoLocate.mockResolvedValue(true);
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getLastKnownPositionAsync.mockResolvedValue({ coords: coordinate });
  await act(async () => {
    renderer.unmount();
    renderer = create(<React.StrictMode><Probe autoLocate /></React.StrictMode>);
  });
  expect(current.loading).toBe(false);
  expect(current.coordinate).toEqual(coordinate);
  expect(current.isPrecise).toBe(true);
});

it.each([false, true])('sans demande automatique autorisée (%s), aucun accès natif avant un geste explicite', async (autoLocate) => {
  await act(async () => { renderer.update(<Probe autoLocate={autoLocate} />); });
  expect(current.loading).toBe(false);
  expect(current.coordinate).toEqual(PARIS_CENTER);
  expect(current.isPrecise).toBe(false);
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
  expect(acquirePosition).not.toHaveBeenCalled();
  acquirePosition.mockResolvedValueOnce({ coords: { latitude: 48.88, longitude: 2.3 } });
  await act(async () => { await current.locate(); });
  expect(current.isPrecise).toBe(true);
});

it.each(['absent-or-rejected-by-native-freshness-filter', 'cache-error'])('cherche un nouveau point quand le cache est %s', async (scenario) => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  if (scenario === 'cache-error') Location.getLastKnownPositionAsync.mockRejectedValueOnce(new Error('Cache unavailable'));
  acquirePosition.mockResolvedValueOnce({ coords: coordinate });
  let result;
  await act(async () => { result = await current.locate(); });
  expect(result).toEqual(coordinate);
  expect(current.coordinate).toEqual(coordinate);
  expect(current.isPrecise).toBe(true);
  expect(acquirePosition).toHaveBeenCalledWith(expect.objectContaining({ aborted: true }));
});

it('conserve une position hors Paris sans la convertir en proximité parisienne', async () => {
  const coordinate = { latitude: 43.6, longitude: 1.44 };
  Location.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: coordinate });
  await act(async () => { await current.locate(); });
  expect(current.coordinate).toEqual(coordinate);
  expect(classifyLocationContext(current)).toBe('outside-paris');
});

it.each(['denied', 'disabled', 'gps-error', 'timeout'])('efface une ancienne position précise puis autorise une reprise après %s', async (failure) => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: coordinate });
  await act(async () => { await current.locate(); });
  expect(current.isPrecise).toBe(true);
  Location.getLastKnownPositionAsync.mockClear();
  acquirePosition.mockClear();
  if (failure === 'denied') Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false });
  if (failure === 'disabled') Location.hasServicesEnabledAsync.mockResolvedValueOnce(false);
  if (failure === 'gps-error') acquirePosition.mockRejectedValueOnce(new Error('GPS unavailable'));
  await act(async () => { void current.locate(); });
  if (failure === 'timeout') await act(async () => { await jest.advanceTimersByTimeAsync(12000); });
  expect(current.isPrecise).toBe(false);
  expect(current.coordinate).toEqual(PARIS_CENTER);
  expect(current.loading).toBe(false);
  expect(current.error).toBe(failure === 'denied' ? 'Position non autorisée' : 'Position indisponible');
  if (failure === 'denied' || failure === 'disabled') {
    expect(Location.getLastKnownPositionAsync).not.toHaveBeenCalled();
    expect(acquirePosition).not.toHaveBeenCalled();
  }
  Location.getLastKnownPositionAsync.mockResolvedValueOnce({ coords: coordinate });
  await act(async () => { await current.locate(); });
  expect(current.coordinate).toEqual(coordinate);
  expect(current.isPrecise).toBe(true);
  expect(current.error).toBeUndefined();
});

it('les appuis simultanés attendent tous la même recherche au lieu de signaler un faux échec', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  let resolve;
  acquirePosition.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  let first;
  let second;
  await act(async () => {
    first = current.locate();
    second = current.locate();
  });
  let results;
  await act(async () => {
    resolve({ coords: coordinate });
    results = await Promise.all([first, second]);
  });
  expect(results).toEqual([coordinate, coordinate]);
  expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(acquirePosition).toHaveBeenCalledTimes(1);
});

it('deux écrans simultanés reçoivent chacun leur résultat sans état global de coordonnées', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getLastKnownPositionAsync.mockResolvedValue({ coords: coordinate });
  shouldAutoLocate.mockResolvedValue(true);
  await act(async () => {
    renderer.update(<><Probe autoLocate /><Probe autoLocate id="map" /></>);
  });
  expect(current.loading).toBe(false);
  expect(peers.map.loading).toBe(false);
  expect(current.coordinate).toEqual(coordinate);
  expect(peers.map.coordinate).toEqual(coordinate);
  expect(acquirePosition).not.toHaveBeenCalled();
});

it('le démontage d’un écran ne termine pas la recherche de l’autre', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  let resolve;
  acquirePosition.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  await act(async () => { renderer.update(<><Probe key="home" /><Probe key="map" id="map" /></>); });
  let homeResult;
  let mapResult;
  await act(async () => {
    homeResult = current.locate();
    mapResult = peers.map.locate();
  });
  await act(async () => { renderer.update(<><Probe key="home" /></>); });
  await expect(mapResult).resolves.toBeUndefined();
  expect(current.loading).toBe(true);
  await act(async () => { resolve({ coords: coordinate }); await homeResult; });
  expect(current.coordinate).toEqual(coordinate);
  expect(current.isPrecise).toBe(true);
});

it('ne limite pas le temps laissé au dialogue de permission, puis borne la recherche à 12 secondes', async () => {
  let resolvePermission;
  Location.requestForegroundPermissionsAsync.mockImplementationOnce(() => new Promise((resolve) => { resolvePermission = resolve; }));
  await act(async () => { void current.locate(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(30000); });
  expect(current.loading).toBe(true);
  expect(Location.hasServicesEnabledAsync).not.toHaveBeenCalled();
  await act(async () => { resolvePermission({ granted: true }); });
  await act(async () => { await jest.advanceTimersByTimeAsync(11999); });
  expect(current.loading).toBe(true);
  await act(async () => { await jest.advanceTimersByTimeAsync(1); });
  expect(current.loading).toBe(false);
});

it.each(['preference', 'permission', 'services', 'cache', 'gps'])('ignore une réponse native tardive après démontage pendant %s', async (stage) => {
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  if (stage === 'preference') {
    shouldAutoLocate.mockReturnValueOnce(pending);
    await act(async () => { renderer.update(<Probe autoLocate />); });
  } else {
    if (stage === 'permission') Location.requestForegroundPermissionsAsync.mockReturnValueOnce(pending);
    if (stage === 'services') Location.hasServicesEnabledAsync.mockReturnValueOnce(pending);
    if (stage === 'cache') Location.getLastKnownPositionAsync.mockReturnValueOnce(pending);
    if (stage === 'gps') acquirePosition.mockReturnValueOnce(pending);
    await act(async () => { void current.locate(); });
  }
  await act(async () => { renderer.unmount(); });
  const lastRendered = current;
  const calls = acquirePosition.mock.calls.length;
  await act(async () => {
    resolve(stage === 'preference' || stage === 'services' ? true
      : stage === 'permission' ? { granted: true } : { coords: { latitude: 48.88, longitude: 2.3 } });
    await jest.advanceTimersByTimeAsync(0);
  });
  expect(current).toBe(lastRendered);
  expect(acquirePosition).toHaveBeenCalledTimes(calls);
  if (stage === 'preference') expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  if (stage === 'permission') expect(Location.hasServicesEnabledAsync).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

it.each(['services', 'cache'])('ne démarre aucune acquisition après expiration pendant %s', async (stage) => {
  let resolve;
  const pending = new Promise((done) => { resolve = done; });
  if (stage === 'services') Location.hasServicesEnabledAsync.mockReturnValueOnce(pending);
  else Location.getLastKnownPositionAsync.mockReturnValueOnce(pending);
  await act(async () => { void current.locate(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(12000); });
  expect(current.loading).toBe(false);
  await act(async () => { resolve(stage === 'services' ? true : null); });
  expect(acquirePosition).not.toHaveBeenCalled();
  expect(current.isPrecise).toBe(false);
});

it('annule le délai et termine les appelants lors du démontage', async () => {
  let result;
  let settled = false;
  await act(async () => {
    void current.locate().then((value) => { result = value; settled = true; });
  });
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  expect(jest.getTimerCount()).toBe(1);
  await act(async () => { renderer.unmount(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(0); });
  expect(jest.getTimerCount()).toBe(0);
  expect(settled).toBe(true);
  expect(result).toBeUndefined();
});

it('retrouve la proximité quand iOS l’autorise, même après un premier essai sans réponse', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  acquirePosition.mockResolvedValueOnce({ coords: coordinate });
  await act(async () => { renderer.update(<Probe autoLocate />); });
  expect(current.coordinate).toEqual(coordinate);
  expect(current.isPrecise).toBe(true);
});

it('arrête la recherche native quand le délai expire', async () => {
  await act(async () => { void current.locate(); });
  const [signal] = acquirePosition.mock.calls[0];
  expect(signal.aborted).toBe(false);
  await act(async () => { await jest.advanceTimersByTimeAsync(12000); });
  expect(signal.aborted).toBe(true);
});

it('libère la recherche et le bouton quand le GPS ne répond jamais', async () => {
  await act(async () => { void current.locate(); });
  expect(current.loading).toBe(true);
  await act(async () => { await jest.advanceTimersByTimeAsync(15000); });
  expect(current.loading).toBe(false);
  expect(current.isPrecise).toBe(false);
  expect(current.error).toBeTruthy();
});

it('ignore une position tardive après expiration et permet une nouvelle recherche', async () => {
  let resolveOld;
  acquirePosition.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
  await act(async () => { void current.locate(); });
  await act(async () => { await jest.advanceTimersByTimeAsync(15000); });
  acquirePosition.mockResolvedValueOnce({ coords: { latitude: 48.88, longitude: 2.3 } });
  await act(async () => { await current.locate(); });
  await act(async () => { resolveOld({ coords: { latitude: 0, longitude: 0 } }); });
  expect(current.coordinate).toEqual({ latitude: 48.88, longitude: 2.3 });
  expect(current.isPrecise).toBe(true);
  expect(current.loading).toBe(false);
});

it('termine immédiatement si la permission est refusée', async () => {
  Location.requestForegroundPermissionsAsync.mockResolvedValueOnce({ granted: false });
  await act(async () => { await current.locate(); });
  expect(current.loading).toBe(false);
  expect(current.isPrecise).toBe(false);
  expect(current.error).toBe('Position non autorisée');
});

it('termine si les services de localisation sont désactivés', async () => {
  Location.hasServicesEnabledAsync.mockResolvedValueOnce(false);
  await act(async () => { void current.locate(); });
  expect(current.loading).toBe(false);
  expect(current.error).toBeTruthy();
});
