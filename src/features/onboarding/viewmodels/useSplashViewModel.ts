import { useAuth } from '@/features/auth';
import { routes } from '@/shared/navigation/routes';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import { hasAcceptedOnboarding } from '../services/onboardingService';

const SPLASH_DURATION_MS = 1800;

// Écran de démarrage : barre de progression puis redirection.
// Session ouverte -> accueil · présentation déjà acceptée -> connexion · sinon -> présentation.
export function useSplashViewModel() {
  const router = useRouter();
  const { user, isReady } = useAuth();
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let cancelled = false;

    if (!isReady) return;

    const run = async () => {
      const [accepted] = await Promise.all([
        hasAcceptedOnboarding(),
        new Promise<void>((resolve) => {
          Animated.timing(progress, {
            toValue: 1,
            duration: SPLASH_DURATION_MS,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }).start(() => resolve());
        }),
      ]);
      if (cancelled) return;
      router.replace(user ? routes.home : accepted ? routes.login : routes.onboarding);
    };

    void run();
    return () => {
      cancelled = true;
    };
    // On attend la session enregistrée, puis on ne redirige qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  return { progress };
}
