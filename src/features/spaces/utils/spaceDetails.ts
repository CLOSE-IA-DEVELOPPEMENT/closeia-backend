import { fr } from '@/i18n';
import type { Space } from '../models/space.type';

// Ligne de détails d'un espace : « 12 documents · Français · École ».
// Le nombre de documents est omis quand le serveur ne le communique pas.
export function spaceDetailsLine(space: Space): string {
  const parts = [
    space.documentCount === null ? null : fr.spaces.documentsCount(space.documentCount),
    fr.spaces.language[space.language],
    fr.spaces.visibility[space.visibility],
  ];
  return parts.filter(Boolean).join(' · ');
}