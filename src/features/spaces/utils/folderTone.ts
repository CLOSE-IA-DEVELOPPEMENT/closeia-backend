import type { FolderTone } from '../models/space.type';

const FOLDER_TONES: FolderTone[] = ['bordeaux', 'orange', 'jaune', 'brun'];

// Les espaces alternent les quatre couleurs de la charte, dans l'ordre d'affichage.
export function toneFor(index: number): FolderTone {
  return FOLDER_TONES[index % FOLDER_TONES.length];
}
