export type SpaceLanguage = 'fr' | 'en';
export type SpaceVisibility = 'school' | 'private';
export type FolderTone = 'bordeaux' | 'orange' | 'jaune' | 'brun';


export type Space = {
  id: string;
  name: string;
  description: string;
  language: SpaceLanguage;
  visibility: SpaceVisibility;
  createdAt: string; // date ISO 8601
  
  documentCount: number | null;
  processingCount: number | null;
};

export type SpacesErrorKind = 'network' | 'forbidden' | 'unknown';
export type SpacesError = Error & { kind: SpacesErrorKind };

export function createSpacesError(kind: SpacesErrorKind): SpacesError {
  return Object.assign(new Error(kind), { kind });
}

export function isSpacesError(value: unknown): value is SpacesError {
  return typeof value === 'object' && value !== null && 'kind' in value;
}