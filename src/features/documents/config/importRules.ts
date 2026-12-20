import type { ImportErrorKind, PickedFile } from '../models/import.types';

// Provisoire : à confirmer auprès du backend (taille maximale, HEIC accepté ou non).
export const MAX_FILE_SIZE_MB = 20;

const MB = 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const ALLOWED_MIME_TYPES = Object.values(MIME_BY_EXTENSION);

export function guessMimeType(fileName: string): string | undefined {
  const extension = fileName.split('.').pop()?.toLowerCase();
  return extension ? MIME_BY_EXTENSION[extension] : undefined;
}

export function normalizeMimeType(mimeType: string): string {
  const value = mimeType.toLowerCase();
  return value === 'image/jpg' ? 'image/jpeg' : value;
}

export function validateFile(file: PickedFile): ImportErrorKind | null {
  if (!ALLOWED_MIME_TYPES.includes(file.mimeType)) return 'unsupported_format';
  if (file.sizeBytes !== null && file.sizeBytes > MAX_FILE_SIZE_MB * MB) return 'file_too_large';
  return null;
}
