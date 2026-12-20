import { fr } from '@/i18n';
import type { Href } from 'expo-router';

// Écran provisoire pour les écrans pas encore réalisés.
// Quand un écran est prêt, il suffit de remplacer la ligne correspondante ci-dessous.
const soon = (title: string): Href => ({ pathname: '/coming-soon', params: { title } });

export const routes = {
  splash: '/',
  onboarding: '/onboarding',
  login: '/login',
  home: '/home',
  spaces: '/spaces',
  spaceDetail: (id: string): Href => ({ pathname: '/spaces/[id]', params: { id } }),

 
  assistanceAR: soon(fr.destinations.assistanceAR),
  profile: soon(fr.destinations.profile),
  search: soon(fr.destinations.search),
  conversations: soon(fr.destinations.conversations),
  offlineSync: soon(fr.destinations.offlineSync),
  newConversation: soon(fr.destinations.newConversation),
  notifications: soon(fr.destinations.notifications),
} as const;
