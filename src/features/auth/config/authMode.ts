import type { AuthUser } from '../models/auth.user';

const DEV_BYPASS_ENABLED = __DEV__ && process.env.EXPO_PUBLIC_DEV_BYPASS_AUTH === 'true';

export const USE_GOOGLE_SIGNIN = !DEV_BYPASS_ENABLED;

// Compte utilisé uniquement quand EXPO_PUBLIC_DEV_BYPASS_AUTH=true en développement.
export const TEST_USER: AuthUser = {
  id: 'test-user',
  name: 'Utilisateur de test',
  email: 'test@dev.local',
  photo: null,
  role: 'student',
};