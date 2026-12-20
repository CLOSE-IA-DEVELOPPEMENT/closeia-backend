import { useAuth } from '@/features/auth';
import { useConnectionStatus } from '@/features/connection';
import { useSpacesViewModel } from '@/features/spaces';
import { fr } from '@/i18n';
import { getInitials } from '../utils/initials';

// Données de l'accueil. Les compteurs sont réels : « Discussions » et « Hors ligne »
// restent à 0 tant que ces fonctionnalités ne sont pas réalisées.
export function useHomeViewModel() {
  const { user } = useAuth();
  const connection = useConnectionStatus();
  const { spaces, isLoading } = useSpacesViewModel();

  const displayName = user?.name?.trim() || user?.email.split('@')[0] || null;
  const recentSpaces = [...spaces]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 2);

  return {
    displayName,
    initials: getInitials(displayName),
    photo: user?.photo ?? null,
    roleLabel: user?.role ? fr.roles[user.role] : null,
    connection,
    loading: isLoading,
    stats: {
      documents: spaces.reduce((total, space) => total + (space.documentCount ?? 0), 0),
      discussions: 0,
      offline: 0,
    },
    recentSpaces,
  };
}