import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { listDocuments } from '../services/documentService';
import {
    isDocumentsError,
    isFinalStatus,
    type DocumentItem,
    type DocumentsErrorKind,
} from '../models/document.type';

const POLL_INTERVAL_MS = 5000;

type LoadMode = 'initial' | 'pull' | 'poll';

export function useDocumentListViewModel(spaceId: string) {
  const [items, setItems] = useState<DocumentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<DocumentsErrorKind | null>(null);

  const inFlight = useRef(false); // une requête est déjà en cours
  const isFocused = useRef(false); // l'écran est visible
  const hasPending = useRef(true); // au moins un document n'est pas terminé
  const loadedOnce = useRef(false);

  const load = useCallback(
    async (mode: LoadMode) => {
      if (inFlight.current) return;
      inFlight.current = true;
      if (mode === 'pull') setIsRefreshing(true);

      try {
        const data = await listDocuments(spaceId);
        if (!isFocused.current) return;
        setItems(data);
        setError(null);
        hasPending.current = data.some((doc) => !isFinalStatus(doc.status));
      } catch (e) {
        if (!isFocused.current) return;
        // Pendant le suivi automatique, une erreur passagère ne doit pas
        // remplacer la liste affichée : on la garde et on réessaie plus tard.
        if (mode !== 'poll') setError(isDocumentsError(e) ? e.kind : 'unknown');
      } finally {
        inFlight.current = false;
        if (isFocused.current) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [spaceId],
  );

  // S'exécute quand l'écran devient visible, et nettoie quand on le quitte.
  useFocusEffect(
    useCallback(() => {
      isFocused.current = true;
      load(loadedOnce.current ? 'poll' : 'initial');
      loadedOnce.current = true;

      const timer = setInterval(() => {
        if (hasPending.current && AppState.currentState === 'active') load('poll');
      }, POLL_INTERVAL_MS);

      return () => {
        isFocused.current = false;
        clearInterval(timer);
      };
    }, [load]),
  );

  const refresh = useCallback(() => load('pull'), [load]);

  const retry = useCallback(() => {
    setError(null);
    setIsLoading(true);
    load('initial');
  }, [load]);

  return { items, isLoading, isRefreshing, error, refresh, retry };
}