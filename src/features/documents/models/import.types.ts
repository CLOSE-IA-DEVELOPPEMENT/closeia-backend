export type ImportSource = 'file' | 'gallery' | 'camera';

export type PickedFile = {
  uri: string;
  name: string;
  mimeType: string;
  sizeBytes: number | null; // null : taille inconnue du téléphone, le serveur la vérifiera
};

export type ImportErrorKind =
  | 'file_too_large'
  | 'unsupported_format'
  | 'duplicate'
  | 'network'
  | 'forbidden'
  | 'camera_denied'
  | 'unknown';

export type UploadError = Error & { kind: ImportErrorKind | 'cancelled' };

export function createUploadError(kind: ImportErrorKind | 'cancelled'): UploadError {
  return Object.assign(new Error(kind), { kind });
}

export function isUploadError(value: unknown): value is UploadError {
  return typeof value === 'object' && value !== null && 'kind' in value;
}

export function isUploadCancelled(value: unknown): boolean {
  return isUploadError(value) && value.kind === 'cancelled';
}