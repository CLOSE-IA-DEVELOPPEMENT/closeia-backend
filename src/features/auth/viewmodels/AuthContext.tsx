import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUser } from '../models/auth.user';
import { isAuthError, type AuthErrorKind } from '../models/auth.errors';
import {
  isApiConfigured,
  setAccessToken,
  setUnauthorizedHandler,
} from '@/shared/api/httpClient';
import {
  isJwtExpired,
  signOutFromBackend,
  verifySessionWithBackend,
} from '../services/authService';
import { signOutGoogle } from '../services/googleSignInService';
import { clearSession, loadSession } from '../services/sessionStore';

type AuthContextValue = {
  user: AuthUser | null;
  /** Faux tant que la session enregistrée n'a pas été relue et vérifiée. */
  isReady: boolean;
  authError: AuthErrorKind | null;
  clearAuthError: () => void;
  signIn: (user: AuthUser) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [authError, setAuthError] = useState<AuthErrorKind | null>(null);

  useEffect(() => {
    setUnauthorizedHandler((code) => {
      const kind: AuthErrorKind =
        code === 'ACCOUNT_SUSPENDED' ? 'account_suspended' : 'session_expired';
      setAccessToken(null);
      setUser(null);
      setAuthError(kind);
      void clearSession();
      void signOutGoogle();
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const bootstrapSession = async () => {
      try {
        const session = await loadSession();
        if (cancelled || !session) return;

        if (isJwtExpired(session.accessToken)) {
          setAccessToken(null);
          await clearSession();
          if (!cancelled) setAuthError('session_expired');
          return;
        }

        setAccessToken(session.accessToken);
        if (!isApiConfigured) {
          if (!cancelled) setUser(session.user);
          return;
        }

        try {
          const verifiedUser = await verifySessionWithBackend();
          if (!cancelled) setUser(verifiedUser);
        } catch (err) {
          if (cancelled) return;
          // Hors ligne : on conserve la session locale non expirée pour la consultation hors connexion.
          if (isAuthError(err) && err.kind === 'network') {
            setUser(session.user);
            return;
          }
          setAccessToken(null);
          await clearSession();
          void signOutGoogle();
          if (!cancelled) {
            setUser(null);
            setAuthError(isAuthError(err) ? err.kind : 'session_expired');
          }
        }
      } finally {
        if (!cancelled) setIsReady(true);
      }
    };

    void bootstrapSession();
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isReady,
      authError,
      clearAuthError: () => setAuthError(null),
      signIn: (newUser) => {
        setAuthError(null);
        setUser(newUser);
      },
      signOut: () => {
        setAuthError(null);
        setUser(null);
        void signOutFromBackend();
        void signOutGoogle();
      },
    }),
    [user, isReady, authError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth doit être utilisé à l'intérieur de AuthProvider");
  }
  return context;
}
