import type { AuthUser, UserRole } from '../models/auth.user';
import { createAuthError, isAuthError, type AuthErrorKind } from '../models/auth.errors';
import {
  getAccessToken,
  httpClient,
  isApiConfigured,
  setAccessToken,
} from '@/shared/api/httpClient';
import { clearSession, saveSession } from './sessionStore';
import axios from 'axios';

const BACKEND_CODES: Record<string, AuthErrorKind> = {
  ACCOUNT_NOT_FOUND: 'account_not_found',
  ACCOUNT_SUSPENDED: 'account_suspended',
  GOOGLE_WORKSPACE_REQUIRED: 'domain_not_allowed',
  EMAIL_DOMAIN_UNKNOWN: 'domain_not_allowed',
  EMAIL_FORMAT_INVALID: 'domain_not_allowed',
  SCHOOL_INACTIVE: 'domain_not_allowed',
  SESSION_EXPIRED: 'session_expired',
  SESSION_REVOKED: 'session_expired',
  UNAUTHENTICATED: 'session_expired',
  GOOGLE_TOKEN_INVALID: 'google_token_invalid',
  GOOGLE_EMAIL_NOT_VERIFIED: 'google_token_invalid',
  GOOGLE_ACCOUNT_CONFLICT: 'google_token_invalid',
  RATE_LIMITED: 'rate_limited',
};

const ROLE_BY_CODE: Record<string, UserRole> = {
  PLATFORM_ADMIN: 'platform_admin',
  SCHOOL_ADMIN: 'school_admin',
  STAFF: 'staff',
  STUDENT: 'student',
  GUEST: 'guest',
};

type RoleInput = string | { code?: unknown };

type SessionPayload = {
  accessToken?: unknown;
  user?: {
    id?: unknown;
    email?: unknown;
    fullName?: unknown;
    avatarUrl?: unknown;
    roles?: unknown;
    schoolId?: unknown;
  };
};

type ProfilePayload = {
  id?: unknown;
  email?: unknown;
  fullName?: unknown;
  firstName?: unknown;
  lastName?: unknown;
  avatarUrl?: unknown;
  roles?: unknown;
  school?: { id?: unknown; name?: unknown } | null;
  status?: unknown;
};

function mapRole(roles: unknown): UserRole | null {
  if (!Array.isArray(roles)) return null;
  for (const role of roles as RoleInput[]) {
    const code =
      typeof role === 'string'
        ? role
        : typeof role === 'object' && role !== null && typeof role.code === 'string'
          ? role.code
          : undefined;
    if (code && ROLE_BY_CODE[code]) {
      return ROLE_BY_CODE[code];
    }
  }
  return null;
}

function mapSessionUser(payload: SessionPayload): AuthUser {
  const user = payload.user;
  if (!user || typeof user.id !== 'string' || typeof user.email !== 'string') {
    throw createAuthError('unknown', 'Réponse utilisateur invalide du serveur');
  }
  return {
    id: user.id,
    name: typeof user.fullName === 'string' ? user.fullName : null,
    email: user.email,
    photo: typeof user.avatarUrl === 'string' ? user.avatarUrl : null,
    role: mapRole(user.roles),
    schoolId: typeof user.schoolId === 'string' ? user.schoolId : null,
  };
}

function mapProfileUser(payload: ProfilePayload): AuthUser {
  if (typeof payload.id !== 'string' || typeof payload.email !== 'string') {
    throw createAuthError('unknown', 'Profil utilisateur invalide du serveur');
  }
  const composedName = [payload.firstName, payload.lastName]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join(' ')
    .trim();
  const fullName =
    typeof payload.fullName === 'string' && payload.fullName.trim().length > 0
      ? payload.fullName.trim()
      : composedName || null;

  return {
    id: payload.id,
    name: fullName,
    email: payload.email,
    photo: typeof payload.avatarUrl === 'string' ? payload.avatarUrl : null,
    role: mapRole(payload.roles),
    schoolId: typeof payload.school?.id === 'string' ? payload.school.id : null,
    schoolName: typeof payload.school?.name === 'string' ? payload.school.name : null,
  };
}

function mapBackendAuthError(error: unknown): { kind: AuthErrorKind; detail?: string } {
  if (!axios.isAxiosError(error)) {
    return {
      kind: 'unknown',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
  if (!error.response) {
    return {
      kind: 'network',
      detail: error.message || 'Aucune réponse du serveur',
    };
  }

  const status = error.response.status;
  const data = error.response.data as { code?: unknown; message?: unknown } | undefined;
  const code = typeof data?.code === 'string' ? data.code : '';
  const serverMessage = Array.isArray(data?.message)
    ? data.message.join(', ')
    : typeof data?.message === 'string'
      ? data.message
      : '';
  const detail = `HTTP ${status}${code ? ` (${code})` : ''}${serverMessage ? ` : ${serverMessage}` : ''}`;

  if (__DEV__) {
    console.warn('[auth] Réponse erreur backend :', detail);
  }

  if (code && BACKEND_CODES[code]) return { kind: BACKEND_CODES[code], detail };
  if (status === 429) return { kind: 'rate_limited', detail };
  if (status === 401) return { kind: 'session_expired', detail };
  if (status === 403) return { kind: 'account_not_found', detail };
  if (status === 404 || status >= 500) return { kind: 'server_error', detail };
  return { kind: 'unknown', detail };
}

export function isJwtExpired(token: string): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    if (typeof globalThis.atob !== 'function') return false;
    const payload = JSON.parse(globalThis.atob(padded)) as { exp?: unknown };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/**
 * Envoie le jeton Google au backend. Le serveur vérifie l'identité,
 * puis n'ouvre la session que si le compte existe déjà en base.
 */
export async function signInWithGoogle(idToken: string): Promise<AuthUser> {
  if (!isApiConfigured) {
    throw createAuthError('network', 'EXPO_PUBLIC_API_URL non configurée');
  }
  if (!idToken) {
    throw createAuthError('google_token_invalid', 'idToken manquant');
  }

  try {
    const { data } = await httpClient.post<SessionPayload>('/auth/google', {
      idToken,
      client: 'mobile',
    });
    if (typeof data.accessToken !== 'string' || !data.accessToken) {
      throw createAuthError('unknown', 'accessToken absent de la réponse');
    }
    const user = mapSessionUser(data);
    setAccessToken(data.accessToken);
    await saveSession({ accessToken: data.accessToken, user });
    return user;
  } catch (error) {
    if (isAuthError(error)) throw error;
    const mapped = mapBackendAuthError(error);
    throw createAuthError(mapped.kind, mapped.detail);
  }
}

/**
 * Vérifie auprès du backend (GET /auth/me) que l'utilisateur existe toujours en base,
 * que son compte est actif et que la session n'a pas été révoquée.
 */
export async function verifySessionWithBackend(): Promise<AuthUser> {
  const token = getAccessToken();
  if (!isApiConfigured || !token) {
    throw createAuthError('session_expired');
  }

  try {
    const { data } = await httpClient.get<ProfilePayload>('/auth/me');
    if (data.status === 'SUSPENDED') {
      throw createAuthError('account_suspended');
    }
    const user = mapProfileUser(data);
    await saveSession({ accessToken: token, user });
    return user;
  } catch (error) {
    if (isAuthError(error)) throw error;
    if (axios.isAxiosError(error) && error.response?.status === 404) {
      throw createAuthError('account_not_found');
    }
    const mapped = mapBackendAuthError(error);
    throw createAuthError(mapped.kind, mapped.detail);
  }
}

/** Ferme la session serveur, puis oublie le jeton local. */
export async function signOutFromBackend(): Promise<void> {
  const tokenToRevoke = getAccessToken();
  setAccessToken(null);
  await clearSession();

  if (!tokenToRevoke || !isApiConfigured) return;

  try {
    await httpClient.post(
      '/auth/logout',
      {},
      { headers: { Authorization: `Bearer ${tokenToRevoke}` } },
    );
  } catch {
    // La session locale est déjà effacée même si le serveur est injoignable.
  }
}
