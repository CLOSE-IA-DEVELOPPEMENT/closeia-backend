import { useState } from 'react';
import { TEST_USER, USE_GOOGLE_SIGNIN } from '../config/authMode';
import { isAuthError, type AuthErrorKind } from '../models/auth.errors';
import { pickGoogleAccount, signOutGoogle } from '../services/googleSignInService';
import { signInWithGoogle } from '../services/authService';
import { useAuth } from './AuthContext';

export type LoginErrorState = {
  kind: AuthErrorKind;
  detail?: string;
};

export function useLoginViewModel() {
  const { signIn, authError, clearAuthError } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<LoginErrorState | null>(null);

  const handleGoogleLogin = async () => {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    clearAuthError();

    let pickedAccount = false;
    try {
      // Mode test (voir config/authMode.ts) : on ouvre la session sans passer par Google.
      if (!USE_GOOGLE_SIGNIN) {
        signIn(TEST_USER);
        return;
      }

      const account = await pickGoogleAccount();
      if (!account) return; // fenêtre Google fermée : rien à faire
      pickedAccount = true;

      // Le backend vérifie le jeton, puis n'ouvre la session que si le compte existe déjà en BD.
      const appUser = await signInWithGoogle(account.idToken);
      signIn(appUser);
    } catch (caught) {
      if (pickedAccount) {
        // Efface le cache Google local pour permettre de choisir un autre compte au prochain essai.
        void signOutGoogle();
      }
      if (isAuthError(caught)) {
        setError({ kind: caught.kind, detail: caught.detail });
      } else {
        setError({
          kind: 'unknown',
          detail: caught instanceof Error ? caught.message : String(caught),
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const activeError: LoginErrorState | null =
    error ?? (authError ? { kind: authError } : null);

  return { isLoading, error: activeError, handleGoogleLogin };
}
