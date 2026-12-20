import * as SecureStore from 'expo-secure-store';

// L'utilisateur a vu la présentation et accepté les conditions : on ne la lui remontre plus.
const ACCEPTED_KEY = 'onboarding.accepted';

export async function hasAcceptedOnboarding(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ACCEPTED_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function markOnboardingAccepted(): Promise<void> {
  await SecureStore.setItemAsync(ACCEPTED_KEY, 'true');
}
