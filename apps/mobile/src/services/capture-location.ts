import * as Location from 'expo-location';

import { acquirePosition } from '@/services/current-position';
import type { CaptureLocation } from '@/services/review-status';

const APPROXIMATE_ACCURACY_METERS = 100;
/** La position n'est qu'une indication : elle ne doit jamais retenir la photo prise. */
const CAPTURE_LOCATION_TIMEOUT_MS = 5000;
const CAPTURE_LOCATION_MAX_AGE_MS = 60_000;

/**
 * Relève la position uniquement si l'utilisateur a déjà accordé la permission.
 * La prise de vue ne déclenche donc jamais une demande supplémentaire juste pour afficher un statut.
 */
export async function readGrantedCaptureLocation(): Promise<CaptureLocation | undefined> {
  const acquisition = new AbortController();
  const timeout = setTimeout(() => acquisition.abort(), CAPTURE_LOCATION_TIMEOUT_MS);
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return undefined;

    const result = await acquirePosition(acquisition.signal, CAPTURE_LOCATION_MAX_AGE_MS);
    const iosReducedAccuracy = permission.ios?.accuracy === 'reduced';
    const measuredAccuracy = result.coords.accuracy;
    return {
      latitude: result.coords.latitude,
      longitude: result.coords.longitude,
      precision:
        iosReducedAccuracy ||
        (typeof measuredAccuracy === 'number' && measuredAccuracy >= APPROXIMATE_ACCURACY_METERS)
          ? 'approximate'
          : 'precise',
    };
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
  }
}
