import * as Location from 'expo-location';
import { useCallback, useEffect, useReducer, useRef } from 'react';

import { PARIS_CENTER } from '@/data/archive';
import { shouldAutoLocate } from '@/services/location-preference';
import {
  createUserLocationState,
  reduceUserLocationState,
} from '@/services/user-location-state';
import type { Coordinate } from '@/types/station';

type UseUserLocationOptions = {
  autoLocate?: boolean;
};

export function useUserLocation({ autoLocate = false }: UseUserLocationOptions = {}) {
  const requestVersion = useRef(0);
  const cancelRequest = useRef<(() => void) | undefined>(undefined);
  const inFlight = useRef<Promise<Coordinate | undefined> | undefined>(undefined);
  const [{ coordinate, isPrecise, loading, error }, dispatch] = useReducer(
    reduceUserLocationState,
    createUserLocationState(PARIS_CENTER, autoLocate),
  );

  const locate = useCallback(() => {
    if (inFlight.current) return inFlight.current;
    inFlight.current = (async () => {
      const version = ++requestVersion.current;
      let active = true;
      const isActive = () => active && version === requestVersion.current;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      dispatch({ type: 'start' });
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!isActive()) return undefined;
        if (!permission.granted) {
          dispatch({ type: 'failure', error: 'Position non autorisée' });
          return;
        }

        // CoreLocation peut attendre indéfiniment, notamment sans GPS simulé.
        // Le délai commence après le choix de permission, pas pendant le dialogue iOS.
        const result = await Promise.race([
          (async () => {
            if (!(await Location.hasServicesEnabledAsync())) {
              throw new Error('Location services disabled');
            }
            if (!isActive()) return undefined;
            // Une position récente du système suffit pour classer les secteurs proches ;
            // une nouvelle acquisition CoreLocation peut attendre malgré ce point disponible.
            const cached = await Location.getLastKnownPositionAsync({
              maxAge: 60000,
              requiredAccuracy: 100,
            }).catch(() => null);
            if (!isActive()) return undefined;
            return cached ?? Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          })(),
          new Promise<never>((_, reject) => {
            cancelRequest.current = () => {
              clearTimeout(timeout);
              reject(new Error('Location cancelled'));
            };
            timeout = setTimeout(() => reject(new Error('Location timeout')), 12000);
          }),
        ]);
        if (!isActive() || !result) return undefined;
        const nextCoordinate = {
          latitude: result.coords.latitude,
          longitude: result.coords.longitude,
        };
        dispatch({ type: 'success', coordinate: nextCoordinate });
        return nextCoordinate;
      } catch {
        if (version === requestVersion.current) dispatch({ type: 'failure', error: 'Position indisponible' });
        return undefined;
      } finally {
        active = false;
        clearTimeout(timeout);
        if (version === requestVersion.current) {
          cancelRequest.current = undefined;
          inFlight.current = undefined;
          dispatch({ type: 'stop' });
        }
      }
    })();
    return inFlight.current;
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!autoLocate) return;
    const initialVersion = requestVersion.current;
    void shouldAutoLocate()
      .then((enabled) => {
        // Une demande explicite a priorité sur une préférence encore en lecture.
        if (cancelled || requestVersion.current !== initialVersion) return;
        if (enabled) return locate();
        dispatch({ type: 'stop' });
        return undefined;
      })
      .catch(() => {
        if (!cancelled && requestVersion.current === initialVersion) void locate();
      });
    return () => { cancelled = true; };
  }, [autoLocate, locate]);

  useEffect(() => () => {
    requestVersion.current += 1;
    // L'API native ponctuelle n'est pas annulable : on libère le délai et ignore sa réponse.
    cancelRequest.current?.();
    cancelRequest.current = undefined;
    inFlight.current = undefined;
  }, []);

  return { coordinate, isPrecise, loading, error, locate };
}
