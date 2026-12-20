import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { ConnectionStatus } from '../models/connection.type';
import { probeConnection } from '../services/connectionService';

// Surveille la connexion tant que l'application est au premier plan.
export function useConnectionStatus(intervalMs = 10_000): ConnectionStatus {
  const [status, setStatus] = useState<ConnectionStatus>('stable');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const check = async () => {
      const next = await probeConnection();
      if (!cancelled) setStatus(next);
    };
    const start = () => {
      void check();
      timer = setInterval(check, intervalMs);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };

    start();
    const subscription = AppState.addEventListener('change', (state) => {
      stop();
      if (state === 'active') start();
    });

    return () => {
      cancelled = true;
      stop();
      subscription.remove();
    };
  }, [intervalMs]);

  return status;
}
