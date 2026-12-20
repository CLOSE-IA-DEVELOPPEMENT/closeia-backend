import { routes } from '@/shared/navigation/routes';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ONBOARDING_PAGES } from '../models/onboarding.type';
import { markOnboardingAccepted } from '../services/onboardingService';

const LAST_PAGE = ONBOARDING_PAGES.length - 1;

export function useOnboardingViewModel() {
  const router = useRouter();
  const [page, setPage] = useState(0);
  const [accepting, setAccepting] = useState(false);
  const isLast = page === LAST_PAGE;

  // « Passer » mène à la dernière page : l'acceptation des conditions reste obligatoire.
  const accept = useCallback(async () => {
    if (accepting) return;
    setAccepting(true);
    try {
      await markOnboardingAccepted();
    } catch {
      // Si l'enregistrement échoue, la présentation sera simplement remontrée au prochain lancement.
    }
    router.replace(routes.login);
  }, [accepting, router]);

  return { page, setPage, isLast, accepting, accept, lastPage: LAST_PAGE };
}
