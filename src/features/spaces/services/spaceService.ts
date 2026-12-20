import { httpClient, isApiConfigured } from '@/shared/api/httpClient';
import axios from 'axios';
import { createSpacesError, type Space, type SpacesErrorKind } from '../models/space.type';

// ---------- Réglages de simulation (développement seulement) ----------
const MOCK_ERROR = process.env.EXPO_PUBLIC_MOCK_SPACES_ERROR as SpacesErrorKind | undefined;
const MOCK_EMPTY = process.env.EXPO_PUBLIC_MOCK_SPACES_EMPTY === 'true';
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const MOCK_SPACES: Space[] = [
  { id: 'space-1', name: 'Règlement intérieur', description: '', language: 'fr', visibility: 'school', createdAt: '2026-11-02T09:00:00Z', documentCount: 3, processingCount: 0 },
  { id: 'space-2', name: 'Mathématiques 4ème année', description: '', language: 'fr', visibility: 'school', createdAt: '2026-11-05T10:30:00Z', documentCount: 12, processingCount: 2 },
  { id: 'space-3', name: 'Procédures d’atelier', description: '', language: 'fr', visibility: 'school', createdAt: '2026-11-09T14:00:00Z', documentCount: 5, processingCount: 0 },
  { id: 'space-4', name: 'English for engineers', description: '', language: 'en', visibility: 'private', createdAt: '2026-11-12T08:15:00Z', documentCount: 0, processingCount: 0 },
];

// ---------- Conversion de la réponse du serveur ----------
// Seul endroit à adapter quand le contrat de l'API sera définitif.
function mapApiSpace(raw: Record<string, unknown>): Space {
  return {
    id: String(raw.id),
    name: typeof raw.name === 'string' ? raw.name : '',
    description: typeof raw.description === 'string' ? raw.description : '',
    language: raw.language === 'en' ? 'en' : 'fr',
    // Le serveur envoie « privacy » : PRIVATE, SCHOOL ou GROUPS (espace d'école réservé à des groupes).
    visibility: raw.privacy === 'PRIVATE' ? 'private' : 'school',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date(0).toISOString(),
    documentCount: typeof raw.documentCount === 'number' ? raw.documentCount : null,
    processingCount: typeof raw.processingCount === 'number' ? raw.processingCount : null,
  };
}

function toSpacesError(error: unknown) {
  if (axios.isAxiosError(error)) {
    if (!error.response) return createSpacesError('network'); // coupure ou délai dépassé
    if (error.response.status === 401 || error.response.status === 403) {
      return createSpacesError('forbidden');
    }
  }
  return createSpacesError('unknown');
}

// ---------- Fonctions utilisées par l'application ----------

// Les espaces de l'école de l'utilisateur. L'école n'est jamais envoyée par le mobile :
// le serveur la déduit du jeton de session et ne renvoie que les espaces autorisés.
export async function listSpaces(): Promise<Space[]> {
  if (!isApiConfigured) {
    if (!__DEV__) throw createSpacesError('unknown');
    await wait(900);
    if (MOCK_ERROR) throw createSpacesError(MOCK_ERROR);
    return MOCK_EMPTY ? [] : MOCK_SPACES;
  }

  try {
    const { data } = await httpClient.get<Record<string, unknown>[]>('/spaces');
    return data.map(mapApiSpace);
  } catch (error) {
    throw toSpacesError(error);
  }
}

// Renvoie null si l'espace n'existe pas ou n'est pas accessible à cet utilisateur.
export async function getSpace(spaceId: string): Promise<Space | null> {
  if (!isApiConfigured) {
    if (!__DEV__) throw createSpacesError('unknown');
    await wait(300);
    if (MOCK_ERROR) throw createSpacesError(MOCK_ERROR);
    return MOCK_EMPTY ? null : (MOCK_SPACES.find((space) => space.id === spaceId) ?? null);
  }

  // Le serveur n'a pas de route « un seul espace » : on le cherche dans la liste autorisée.
  try {
    const { data } = await httpClient.get<Record<string, unknown>[]>('/spaces');
    const found = data.find((raw) => String(raw.id) === spaceId);
    return found ? mapApiSpace(found) : null;
  } catch (error) {
    throw toSpacesError(error);
  }
}