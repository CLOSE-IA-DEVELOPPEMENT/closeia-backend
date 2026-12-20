import * as SecureStore from 'expo-secure-store';
import type { AuthUser } from '../models/auth.user';

const TOKEN_KEY = 'closeia.accessToken';
const USER_KEY = 'closeia.user';

export type StoredSession = {
  accessToken: string;
  user: AuthUser;
};

export async function saveSession(session: StoredSession): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(session.user));
}

export async function loadSession(): Promise<StoredSession | null> {
  const [accessToken, rawUser] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(USER_KEY),
  ]);
  if (!accessToken || !rawUser) return null;

  try {
    const user = JSON.parse(rawUser) as AuthUser;
    if (!user?.id || !user.email) return null;
    return { accessToken, user };
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(USER_KEY),
  ]);
}
