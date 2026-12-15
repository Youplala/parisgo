import * as Location from 'expo-location';
import { Alert, Linking } from 'react-native';

import type { Coordinate } from '@/types/station';

/**
 * Localise après un geste explicite et n'explique l'échec que s'il est utile.
 * Un refus qui vient d'être exprimé dans la demande système est respecté sans relance ;
 * un refus antérieur, que le système ne redemande plus, renvoie vers les Réglages.
 */
export async function locateOrExplain(
  locate: () => Promise<Coordinate | undefined>,
): Promise<Coordinate | undefined> {
  const before = await Location.getForegroundPermissionsAsync().catch(() => undefined);
  const coordinate = await locate();
  if (coordinate) return coordinate;

  if (before && !before.granted) {
    if (!before.canAskAgain) {
      Alert.alert(
        'Localisation désactivée',
        'Pour voir les photos de 1970 proches de vous, vous pouvez activer la localisation dans les Réglages.',
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Ouvrir les Réglages', onPress: () => void Linking.openSettings().catch(() => {}) },
        ],
      );
      return undefined;
    }
    const after = await Location.getForegroundPermissionsAsync().catch(() => undefined);
    if (!after?.granted) return undefined;
  }

  Alert.alert(
    'Position non disponible',
    'Votre position n’a pas pu être déterminée. Réessayez dans un instant.',
  );
  return undefined;
}
