import { fr } from '@/i18n';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { isSpacesError, type Space, type SpacesErrorKind } from '../models/space.type';
import { listSpaces } from '../services/spaceService';


type LoadMode = 'initial' | 'pull' | 'silent';

export function useSpacesViewModel() {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<SpacesErrorKind | null>(null);

  const inFlight = useRef(false);
  const isFocused = useRef(false);
  const loadedOnce = useRef(false);

  const load = useCallback(async (mode: LoadMode) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (mode === 'pull') setIsRefreshing(true);

    try {
      const data = await listSpaces();
      if (!isFocused.current) return;
      setSpaces(data);
      setError(null);
    } catch (caught) {
      if (!isFocused.current) return;
      // Rechargement silencieux : une erreur passagère ne remplace pas la liste affichée.
      if (mode !== 'silent') setError(isSpacesError(caught) ? caught.kind : 'unknown');
    } finally {
      inFlight.current = false;
      if (isFocused.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  // La liste est rechargée à chaque retour sur l'écran : un espace publié entre-temps apparaît.
  useFocusEffect(
    useCallback(() => {
      isFocused.current = true;
      void load(loadedOnce.current ? 'silent' : 'initial');
      loadedOnce.current = true;
      return () => {
        isFocused.current = false;
      };
    }, [load]),
  );

  const refresh = useCallback(() => load('pull'), [load]);

  const retry = useCallback(() => {
    setError(null);
    setIsLoading(true);
    void load('initial');
  }, [load]);

  const subtitle = isLoading
    ? fr.spaces.subtitleLoading
    : error && spaces.length === 0
      ? ''
      : fr.spaces.subtitle(spaces.length);

  return { spaces, subtitle, isLoading, isRefreshing, error, refresh, retry };
}