export const statusColors = {
  neutral: { text: '#6D4C41', background: '#F3E9E0' },
  progress: { text: '#8A4B00', background: '#FFE0B2' },
  success: { text: '#1B5E20', background: '#E3F4E1' },
  danger: { text: '#B3261E', background: '#FDE7E4' },
} as const;

// Point de statut de connexion (accueil et profil). Toujours doublé d'un texte.
export const connectionColors = {
  stable: '#2E7D32',
  unstable: '#F9A825',
  offline: '#B3261E',
} as const;
