export type AuthErrorKind =
  | 'network'
  | 'account_not_found'
  | 'account_suspended'
  | 'domain_not_allowed'
  | 'session_expired'
  | 'play_services'
  | 'google_config'
  | 'google_token_invalid'
  | 'rate_limited'
  | 'server_error'
  | 'unknown';

export type AuthError = Error & { kind: AuthErrorKind; detail?: string };

export function createAuthError(kind: AuthErrorKind, detail?: string): AuthError {
  return Object.assign(new Error(detail ?? kind), { kind, ...(detail ? { detail } : {}) });
}

export function isAuthError(value: unknown): value is AuthError {
  return typeof value === 'object' && value !== null && 'kind' in value;
}