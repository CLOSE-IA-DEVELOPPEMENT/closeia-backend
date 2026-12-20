import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { Space } from '../models/space.type';
import { getSpace } from '../services/spaceService';

// L'écran de détail ne gère que l'espace. La liste des documents et l'import
// sont pris en charge par la fonctionnalité documents.
export function useSpaceDetailViewModel(spaceId: string) {
  const [space, setSpace] = useState<Space | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      getSpace(spaceId)
        .then((loaded) => {
          if (cancelled) return;
          setSpace(loaded);
          setError(false);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }, [spaceId]),
  );

  return { space, loading, error };
}