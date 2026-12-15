import { beforeEach, expect, it, jest } from '@jest/globals';
import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

import { locateOrExplain } from '@/services/location-feedback';

jest.mock('expo-location', () => ({ getForegroundPermissionsAsync: jest.fn() }));

const permission = (granted, canAskAgain) => ({ granted, canAskAgain });
const notFound = async () => undefined;

beforeEach(() => {
  jest.restoreAllMocks();
  Location.getForegroundPermissionsAsync.mockReset();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
});

it('rend la position trouvée sans message', async () => {
  const coordinate = { latitude: 48.88, longitude: 2.3 };
  Location.getForegroundPermissionsAsync.mockResolvedValue(permission(true, true));
  expect(await locateOrExplain(async () => coordinate)).toEqual(coordinate);
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('respecte un refus exprimé à l’instant dans la demande système, sans relance', async () => {
  Location.getForegroundPermissionsAsync
    .mockResolvedValueOnce(permission(false, true))
    .mockResolvedValueOnce(permission(false, false));
  expect(await locateOrExplain(notFound)).toBeUndefined();
  expect(Alert.alert).not.toHaveBeenCalled();
});

it('renvoie vers les Réglages après un refus antérieur', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValue(permission(false, false));
  await locateOrExplain(notFound);
  const [title, , buttons] = Alert.alert.mock.calls[0];
  expect(title).toBe('Localisation désactivée');
  expect(buttons.map(({ text }) => text)).toEqual(['Annuler', 'Ouvrir les Réglages']);
  buttons[1].onPress();
  expect(Linking.openSettings).toHaveBeenCalledTimes(1);
});

it('signale une position introuvable malgré l’accord', async () => {
  Location.getForegroundPermissionsAsync.mockResolvedValue(permission(true, true));
  await locateOrExplain(notFound);
  expect(Alert.alert).toHaveBeenCalledWith('Position non disponible', expect.any(String));
});
