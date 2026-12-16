import { afterEach, beforeEach, expect, it, jest } from '@jest/globals';
import * as Location from 'expo-location';

import { acquirePosition } from '@/services/current-position';
import { readGrantedCaptureLocation } from '@/services/capture-location';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getCurrentPositionAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));

const remove = jest.fn();
let deliver;
let fail;
const position = (accuracy, ageMs = 0, latitude = 48.88) => ({
  timestamp: Date.now() - ageMs,
  coords: { latitude, longitude: 2.3, accuracy },
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  Location.watchPositionAsync.mockImplementation(async (_, onPosition, onError) => {
    deliver = onPosition;
    fail = onError;
    return { remove };
  });
});
afterEach(() => { jest.useRealTimers(); });

const start = async () => {
  const controller = new AbortController();
  const outcome = jest.fn();
  void acquirePosition(controller.signal).then(outcome, (error) => outcome(error.message));
  await jest.advanceTimersByTimeAsync(0);
  return { controller, outcome };
};

it('rend la première bonne position sans attendre, puis arrête le suivi', async () => {
  const { outcome } = await start();
  const found = position(40);
  deliver(found);
  await jest.advanceTimersByTimeAsync(0);
  expect(outcome).toHaveBeenCalledWith(found);
  expect(remove).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

it.each([['approximative', 4000, 0], ['un peu ancienne', 40, 5 * 60_000]])(
  'se contente d’une position %s après un court délai', async (_, accuracy, age) => {
    const { outcome } = await start();
    const coarse = position(accuracy, age);
    deliver(coarse);
    await jest.advanceTimersByTimeAsync(2499);
    expect(outcome).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(outcome).toHaveBeenCalledWith(coarse);
    expect(remove).toHaveBeenCalledTimes(1);
  });

it('préfère la bonne position arrivée pendant ce délai', async () => {
  const { outcome } = await start();
  deliver(position(4000));
  const good = position(30, 0, 48.86);
  deliver(good);
  await jest.advanceTimersByTimeAsync(5000);
  expect(outcome.mock.calls).toEqual([[good]]);
});

it('ignore une position d’un trajet précédent', async () => {
  const { controller, outcome } = await start();
  deliver(position(10, 60 * 60_000));
  await jest.advanceTimersByTimeAsync(5000);
  expect(outcome).not.toHaveBeenCalled();
  controller.abort();
  await jest.advanceTimersByTimeAsync(0);
  expect(outcome).toHaveBeenCalledWith('Location aborted');
  expect(remove).toHaveBeenCalledTimes(1);
});

it('arrête aussi un suivi qui s’ouvre après l’annulation', async () => {
  let open;
  Location.watchPositionAsync.mockImplementationOnce(() => new Promise((resolve) => { open = resolve; }));
  const { controller } = await start();
  controller.abort();
  await jest.advanceTimersByTimeAsync(0);
  open({ remove });
  await jest.advanceTimersByTimeAsync(0);
  expect(remove).toHaveBeenCalledTimes(1);
});

it('transmet une erreur native', async () => {
  const { outcome } = await start();
  fail('Location unavailable');
  await jest.advanceTimersByTimeAsync(0);
  expect(outcome).toHaveBeenCalledWith('Location unavailable');
});

it('ne retient jamais une photo prise quand la position n’arrive pas', async () => {
  const outcome = jest.fn();
  void readGrantedCaptureLocation().then(outcome);
  await jest.advanceTimersByTimeAsync(5000);
  expect(outcome).toHaveBeenCalledWith(undefined);
  expect(remove).toHaveBeenCalledTimes(1);
});

it('enregistre la position de la photo avec sa précision', async () => {
  const outcome = jest.fn();
  void readGrantedCaptureLocation().then(outcome);
  await jest.advanceTimersByTimeAsync(0);
  deliver(position(40));
  await jest.advanceTimersByTimeAsync(0);
  expect(outcome).toHaveBeenCalledWith({ latitude: 48.88, longitude: 2.3, precision: 'precise' });
});
