// Les trois pages de présentation, dans l'ordre.
export const ONBOARDING_PAGES = ['ask', 'sources', 'offline'] as const;
export type OnboardingPage = (typeof ONBOARDING_PAGES)[number];
