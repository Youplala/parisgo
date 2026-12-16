import * as Location from 'expo-location';
import { Platform } from 'react-native';

const GOOD_ACCURACY_METERS = 100;
const FRESH_MS = 60_000;
/** Au-delà, une position gardée par iOS peut dater d'un trajet précédent. */
const MAX_AGE_MS = 10 * 60_000;
/** Temps laissé à iOS pour affiner une première position grossière ou un peu ancienne. */
const REFINE_DELAY_MS = 2500;

/**
 * Cherche la position actuelle et la rend dès qu'elle est exploitable, jusqu'à l'annulation du signal.
 * Sous iOS, la demande ponctuelle (`getCurrentPositionAsync`) peut attendre longtemps la précision
 * voulue sans livrer les positions déjà reçues. Le suivi les donne au fur et à mesure : on garde la
 * première bonne, sinon la dernière reçue après un court délai.
 */
export async function acquirePosition(
  signal: AbortSignal,
  maxAgeMs = MAX_AGE_MS,
): Promise<Location.LocationObject> {
  if (signal.aborted) throw new Error('Location aborted');
  const aborted = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => reject(new Error('Location aborted')));
  });
  if (Platform.OS !== 'ios') {
    return Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      aborted,
    ]);
  }

  let finished = false;
  let subscription: Location.LocationSubscription | undefined;
  let refine: ReturnType<typeof setTimeout> | undefined;
  let latest: Location.LocationObject | undefined;
  const usable = new Promise<Location.LocationObject>((resolve, reject) => {
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced },
      (position) => {
        const age = Date.now() - position.timestamp;
        if (finished || age > maxAgeMs) return;
        latest = position;
        if (age <= FRESH_MS && (position.coords.accuracy ?? Infinity) <= GOOD_ACCURACY_METERS) {
          resolve(position);
        } else {
          refine ??= setTimeout(() => { if (latest) resolve(latest); }, REFINE_DELAY_MS);
        }
      },
      (reason) => reject(new Error(reason)),
    ).then((started) => {
      // La recherche a pu finir pendant l'ouverture du suivi : il ne doit jamais rester actif.
      if (finished) started.remove();
      else subscription = started;
    }, reject);
  });

  try {
    return await Promise.race([usable, aborted]);
  } finally {
    finished = true;
    clearTimeout(refine);
    subscription?.remove();
  }
}
