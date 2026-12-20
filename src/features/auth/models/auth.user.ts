// Rôles prévus par le cahier des charges (§4.7).
export type UserRole = 'platform_admin' | 'school_admin' | 'staff' | 'student' | 'guest';

// Utilisateur connecté, tel que connu par l'application.
export type AuthUser = {
  id: string;
  name: string | null;
  email: string;
  photo: string | null;
  // Renseigné par le backend après la connexion (rôle dans l'école de l'utilisateur).
  role?: UserRole | null;
  schoolId?: string | null;
  schoolName?: string | null;
};

// Seuls les administrateurs ont la permission « spaces.write » côté serveur :
// les autres rôles consultent les espaces sans pouvoir y importer de documents.
export function canManageSpaces(role: UserRole | null | undefined): boolean {
  return role === 'platform_admin' || role === 'school_admin';
}
