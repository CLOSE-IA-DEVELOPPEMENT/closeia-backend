import { createAuthError, isAuthError } from '../models/auth.errors';
import type { AuthUser } from '../models/auth.user';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');

export type GoogleAccount = { user: AuthUser; idToken: string };

let configured = false;

function isGoogleModule(value: unknown): value is GoogleModule {
  if (typeof value !== 'object' || value === null || !('GoogleSignin' in value)) {
    return false;
  }
  const { GoogleSignin } = value;
  return (
    typeof GoogleSignin === 'object' &&
    GoogleSignin !== null &&
    'configure' in GoogleSignin &&
    typeof GoogleSignin.configure === 'function'
  );
}

// Le module natif n'est chargé qu'au moment d'utiliser Google : Expo Go ne le contient pas,
// et un import au démarrage ferait planter l'application même quand Google n'est pas utilisé.
function loadGoogle(): GoogleModule {
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
  if (!webClientId) {
    if (__DEV__) {
      console.warn('[google-signin] EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID est manquant.');
    }
    throw createAuthError('google_config', 'EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID manquant');
  }

  let google: unknown;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    google = require('@react-native-google-signin/google-signin');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (__DEV__) {
      console.warn(
        '[google-signin] Module natif indisponible (build natif / dev-client requis, Expo Go non supporté) :',
        msg,
      );
    }
    throw createAuthError('google_config', `Module natif absent (${msg})`);
  }

  if (!isGoogleModule(google)) {
    throw createAuthError(
      'google_config',
      'Module Google Sign-In indisponible. Expo Go n’est pas pris en charge : reconstruisez l’application avec le plugin natif.',
    );
  }

  if (!configured) {
    try {
      google.GoogleSignin.configure({
        webClientId,
        offlineAccess: false,
      });
      configured = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (__DEV__) {
        console.warn('[google-signin] Échec de GoogleSignin.configure :', msg);
      }
      throw createAuthError('google_config', `configure() : ${msg}`);
    }
  }
  return google;
}

// Ouvre la fenêtre Google. Renvoie null si l'utilisateur la ferme sans choisir de compte.
export async function pickGoogleAccount(): Promise<GoogleAccount | null> {
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = loadGoogle();

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;

    const { user } = response.data;
    let idToken = response.data.idToken ?? '';
    if (!idToken) {
      const tokens = await GoogleSignin.getTokens().catch(() => null);
      idToken = tokens?.idToken ?? '';
    }
    if (!idToken) {
      if (__DEV__) {
        console.warn(
          '[google-signin] Aucun idToken renvoyé par Google. Vérifiez EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.',
        );
      }
      throw createAuthError('google_token_invalid', 'idToken Google absent');
    }

    return {
      user: { id: user.id, name: user.name, email: user.email, photo: user.photo },
      idToken,
    };
  } catch (caught) {
    if (isAuthError(caught)) throw caught;

    if (isErrorWithCode(caught)) {
      const detail = `Google SDK [${caught.code}] ${caught.message ?? ''}`.trim();
      if (__DEV__) {
        console.warn('[google-signin]', detail);
      }
      if (
        caught.code === statusCodes.SIGN_IN_CANCELLED ||
        caught.code === statusCodes.IN_PROGRESS ||
        caught.code === '12501' ||
        caught.code === '12502'
      ) {
        return null;
      }
      if (caught.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw createAuthError('play_services', detail);
      }
      // Code 7 = NETWORK_ERROR sur Android Google Play Services
      if (caught.code === '7') {
        throw createAuthError('network', detail);
      }
      // Code 10 = DEVELOPER_ERROR, 12500 = SIGN_IN_FAILED (OAuth / SHA-1 / Consent screen)
      if (caught.code === '10' || caught.code === '12500') {
        throw createAuthError('google_config', detail);
      }
      throw createAuthError('unknown', detail);
    }

    const detail = caught instanceof Error ? caught.message : String(caught);
    if (__DEV__) {
      console.warn('[google-signin] Erreur inattendue :', detail);
    }
    throw createAuthError('unknown', detail);
  }
}

export async function signOutGoogle(): Promise<void> {
  try {
    const { GoogleSignin } = loadGoogle();
    await GoogleSignin.signOut();
  } catch {
    // Expo Go ou session Google déjà fermée : la session applicative reste la référence.
  }
}
