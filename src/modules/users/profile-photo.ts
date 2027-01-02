/** Photos importées depuis les paramètres. Les autres adresses viennent de Google. */
const PHOTO_PATH = '/api/auth/photos/';

export const photoPath = (photoId: string): string => `${PHOTO_PATH}${photoId}`;

/** Identifiant d'une photo importée ; null si la photo vient de Google ou s'il n'y en a pas. */
export const uploadedPhotoId = (avatarUrl: string | null | undefined): string | null =>
  avatarUrl?.startsWith(PHOTO_PATH) ? avatarUrl.slice(PHOTO_PATH.length) : null;

/** La base garde un chemin ; l'application mobile a besoin de l'adresse complète. */
export const publicPhotoUrl = (avatarUrl: string | null): string | null =>
  uploadedPhotoId(avatarUrl) && process.env.FRONTEND_URL
    ? new URL(avatarUrl!, process.env.FRONTEND_URL).href
    : avatarUrl;
