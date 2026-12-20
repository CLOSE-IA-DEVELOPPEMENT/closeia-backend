import { apiBaseUrl } from '@/shared/api/httpClient';
import type { ConnectionStatus } from '../models/connection.type';

const CUSTOM_PROBE_URL = process.env.EXPO_PUBLIC_CONNECTIVITY_URL?.trim();
const FALLBACK_PROBE_URL = 'https://clients3.google.com/generate_204';
const TIMEOUT_MS = 5000; // au-delà : connexion jugée instable
const SLOW_MS = 1500; // réponse lente : connexion jugée instable

export async function probeConnection(): Promise<ConnectionStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const startedAt = Date.now();

  const useBackendHealth = !CUSTOM_PROBE_URL && Boolean(apiBaseUrl);
  const targetUrl = CUSTOM_PROBE_URL || (apiBaseUrl ? `${apiBaseUrl}/health` : FALLBACK_PROBE_URL);

  try {
    const response = await fetch(targetUrl, {
      method: useBackendHealth ? 'GET' : 'HEAD',
      signal: controller.signal,
    });
    if (useBackendHealth && !response.ok) {
      return 'unstable';
    }
    return Date.now() - startedAt > SLOW_MS ? 'unstable' : 'stable';
  } catch {
    // Délai dépassé : le réseau existe mais répond trop lentement.
    // Échec immédiat : aucune connexion.
    return controller.signal.aborted ? 'unstable' : 'offline';
  } finally {
    clearTimeout(timer);
  }
}
