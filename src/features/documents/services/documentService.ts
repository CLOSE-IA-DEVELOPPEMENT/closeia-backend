import { httpClient, isApiConfigured } from '@/shared/api/httpClient';
import axios from 'axios';
import {
  createDocumentsError,
  type DocumentItem,
  type DocumentStatus,
  type DocumentsErrorKind,
} from '../models/document.type';
import {
  createUploadError,
  type ImportErrorKind,
  type PickedFile,
  type UploadError,
} from '../models/import.types';

// ---------- Réglages de simulation (développement seulement) ----------
const MOCK_LIST_ERROR = process.env.EXPO_PUBLIC_MOCK_DOCUMENTS_ERROR as DocumentsErrorKind | undefined;
const MOCK_EMPTY = process.env.EXPO_PUBLIC_MOCK_DOCUMENTS_EMPTY === 'true';
const MOCK_UPLOAD_ERROR = process.env.EXPO_PUBLIC_MOCK_UPLOAD_ERROR as ImportErrorKind | undefined;

const UPLOAD_TIMEOUT_MS = 120_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();

// ---------- Données simulées ----------
const STEPS: DocumentStatus[] = ['pending', 'ocr', 'segmenting', 'indexing', 'available'];
const STEP_MS = 5000;
const STARTED_AT = Date.now();

// Un document avance d'une étape toutes les 5 secondes depuis sa création.
function statusFromAge(createdAtMs: number): DocumentStatus {
  const step = Math.floor((Date.now() - createdAtMs) / STEP_MS);
  return STEPS[Math.min(Math.max(step, 0), STEPS.length - 1)];
}

// Documents « importés » pendant la session : gardés en mémoire seulement.
const mockUploads: DocumentItem[] = [];

function buildMockDocuments(spaceId: string): DocumentItem[] {
  return [
    { id: 'doc-1', spaceId, name: 'Reglement_interieur_2026.pdf', mimeType: 'application/pdf', sizeBytes: 2_450_000, status: 'available', createdAt: minutesAgo(1440) },
    { id: 'doc-2', spaceId, name: 'Cours_mathematiques_chapitre_3_scan.pdf', mimeType: 'application/pdf', sizeBytes: 18_700_000, status: 'indexing', createdAt: minutesAgo(30) },
    { id: 'doc-3', spaceId, name: 'Photo_tableau.jpg', mimeType: 'image/jpeg', sizeBytes: 3_200_000, status: 'ocr', createdAt: minutesAgo(10) },
    { id: 'doc-4', spaceId, name: 'Notice_machine_atelier.pdf', mimeType: 'application/pdf', sizeBytes: 640_000, status: 'error', createdAt: minutesAgo(120) },
    { id: 'doc-live', spaceId, name: 'Nouveau_document.pdf', mimeType: 'application/pdf', sizeBytes: 980_000, status: statusFromAge(STARTED_AT), createdAt: new Date(STARTED_AT).toISOString() },
  ];
}

export type UploadOptions = {
  onProgress?: (ratio: number) => void; // de 0 à 1
  signal?: AbortSignal;
};

async function mockUpload(spaceId: string, file: PickedFile, { onProgress, signal }: UploadOptions) {
  if (MOCK_UPLOAD_ERROR) {
    await wait(600);
    throw createUploadError(MOCK_UPLOAD_ERROR);
  }
  const steps = 20;
  for (let i = 1; i <= steps; i++) {
    if (signal?.aborted) throw createUploadError('cancelled');
    await wait(150);
    onProgress?.(i / steps);
  }
  mockUploads.unshift({
    id: `upload-${Date.now()}`,
    spaceId,
    name: file.name,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes ?? 0,
    status: 'pending',
    createdAt: new Date().toISOString(),
  });
}

// ---------- Appels au vrai serveur ----------
// Contrat du backend : GET et POST /spaces/:id/sources (voir son Swagger sur /api/docs).
// Statuts du serveur : PENDING, PROCESSING (OCR, découpage, indexation), AVAILABLE, ERROR.
const API_STATUS: Record<string, DocumentStatus> = {
  PENDING: 'pending',
  PROCESSING: 'indexing',
  AVAILABLE: 'available',
  ERROR: 'error',
};

function mapApiStatus(value: string): DocumentStatus {
  const known = API_STATUS[value.toUpperCase()];
  if (known) return known;
  const status = value.toLowerCase() as DocumentStatus;
  if (STEPS.includes(status) || status === 'error') return status;
  if (__DEV__) console.warn('[documents] statut inconnu :', value);
  return 'pending';
}

function mapApiDocument(raw: any, spaceId: string): DocumentItem {
  return {
    id: String(raw.id),
    spaceId,
    name: String(raw.title ?? raw.originalName ?? raw.name ?? ''),
    mimeType: String(raw.mimeType),
    sizeBytes: Number(raw.sizeBytes ?? 0),
    status: mapApiStatus(String(raw.status)),
    createdAt: String(raw.createdAt),
  };
}

function toUploadError(error: unknown): UploadError {
  if (axios.isCancel(error)) return createUploadError('cancelled');
  if (axios.isAxiosError(error)) {
    if (!error.response) return createUploadError('network'); // coupure ou délai dépassé
    // Le serveur répond 400 avec un message pour un format ou une taille refusés.
    const message = String((error.response.data as { message?: unknown } | undefined)?.message ?? '');
    if (error.response.status === 400) {
      if (/taille maximale/i.test(message)) return createUploadError('file_too_large');
      if (/format non accepté/i.test(message)) return createUploadError('unsupported_format');
    }
    switch (error.response.status) {
      case 401:
      case 403:
        return createUploadError('forbidden');
      case 409:
        return createUploadError('duplicate');
      case 413:
        return createUploadError('file_too_large');
      case 415:
        return createUploadError('unsupported_format');
    }
  }
  return createUploadError('unknown');
}

// ---------- Fonctions utilisées par l'application ----------
export async function listDocuments(spaceId: string): Promise<DocumentItem[]> {
  if (!isApiConfigured) {
    if (!__DEV__) throw createDocumentsError('unknown');
    await wait(400);
    if (MOCK_LIST_ERROR) throw createDocumentsError(MOCK_LIST_ERROR);
    const uploads = mockUploads
      .filter((doc) => doc.spaceId === spaceId)
      .map((doc) => ({ ...doc, status: statusFromAge(new Date(doc.createdAt).getTime()) }));
    return [...uploads, ...(MOCK_EMPTY ? [] : buildMockDocuments(spaceId))];
  }

  try {
    const { data } = await httpClient.get<unknown[]>(`/spaces/${spaceId}/sources`);
    return data.map((raw) => mapApiDocument(raw, spaceId));
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (!error.response) throw createDocumentsError('network');
      if (error.response.status === 401 || error.response.status === 403) {
        throw createDocumentsError('forbidden');
      }
    }
    throw createDocumentsError('unknown');
  }
}

export async function uploadDocument(
  spaceId: string,
  file: PickedFile,
  options: UploadOptions = {},
): Promise<void> {
  if (!isApiConfigured) {
    if (!__DEV__) throw createUploadError('unknown');
    return mockUpload(spaceId, file, options);
  }

  const form = new FormData();
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);

  try {
    await httpClient.post(`/spaces/${spaceId}/sources`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: UPLOAD_TIMEOUT_MS,
      signal: options.signal,
      onUploadProgress: (event) => {
        if (event.total) options.onProgress?.(event.loaded / event.total);
      },
    });
  } catch (error) {
    throw toUploadError(error);
  }
}