export const Permission = {
  DashboardRead: 'dashboard.read',
  SchoolsRead: 'schools.read',
  SchoolsWrite: 'schools.write',
  UsersRead: 'users.read',
  UsersWrite: 'users.write',
  RolesRead: 'roles.read',
  RolesWrite: 'roles.write',
  AssignmentsRead: 'assignments.read',
  AssignmentsWrite: 'assignments.write',
  DocumentsRead: 'documents.read',
  DocumentsWrite: 'documents.write',
  SpacesRead: 'spaces.read',
  SpacesWrite: 'spaces.write',
  GroupsRead: 'groups.read',
  GroupsWrite: 'groups.write',
  ConversationsRead: 'conversations.read',
  ConversationsWrite: 'conversations.write',
  AuditRead: 'audit.read',
  ChatUse: 'chat.use',
} as const;

export const ALL_PERMISSIONS: readonly string[] = Object.values(Permission);

export const DocumentScope = {
  Platform: 'PLATFORM',
  School: 'SCHOOL',
  AssignedSpaces: 'ASSIGNED_SPACES',
  OwnDocuments: 'OWN_DOCUMENTS',
} as const;

export type DocumentScope = (typeof DocumentScope)[keyof typeof DocumentScope];

export const ALL_DOCUMENT_SCOPES: readonly DocumentScope[] =
  Object.values(DocumentScope);
export const ASSIGNABLE_DOCUMENT_SCOPES: readonly DocumentScope[] = [
  DocumentScope.School,
  DocumentScope.AssignedSpaces,
  DocumentScope.OwnDocuments,
];

export const RoleCode = {
  PlatformAdmin: 'PLATFORM_ADMIN',
  SchoolAdmin: 'SCHOOL_ADMIN',
  Staff: 'STAFF',
  Student: 'STUDENT',
  Guest: 'GUEST',
} as const;

/** Rôles autorisés sur le portail web et à la connexion par mot de passe. */
export const ADMIN_ROLE_CODES: readonly string[] = [
  RoleCode.PlatformAdmin,
  RoleCode.SchoolAdmin,
];

/** Rôle donné à un compte créé à sa première connexion : aucun droit documentaire. */
export const DEFAULT_ROLE_CODE: string = RoleCode.Guest;

export interface DefaultRoleDefinition {
  code: string;
  name: string;
  description: string;
  permissions: readonly string[];
  documentScopes: readonly DocumentScope[];
}

/**
 * Cahier des charges, 4.7 : documents publiés pour son école ou son groupe.
 * Une source attribuée à des groupes reste réservée à leurs membres, même dans un espace « École ».
 */
const SCHOOL_MEMBER_SCOPES: readonly DocumentScope[] = [
  DocumentScope.School,
  DocumentScope.AssignedSpaces,
  DocumentScope.OwnDocuments,
];

export const DEFAULT_ROLES: DefaultRoleDefinition[] = [
  {
    code: RoleCode.PlatformAdmin,
    name: 'Administrateur plateforme',
    description: 'Contrôle total de la plateforme.',
    permissions: ALL_PERMISSIONS,
    documentScopes: ALL_DOCUMENT_SCOPES,
  },
  {
    code: RoleCode.SchoolAdmin,
    name: 'Administrateur école',
    description:
      'Administre les utilisateurs et les documents de son établissement.',
    permissions: [
      Permission.DashboardRead,
      Permission.SchoolsRead,
      Permission.UsersRead,
      Permission.UsersWrite,
      Permission.RolesRead,
      Permission.AssignmentsRead,
      Permission.AssignmentsWrite,
      Permission.DocumentsRead,
      Permission.DocumentsWrite,
      Permission.SpacesRead,
      Permission.SpacesWrite,
      Permission.GroupsRead,
      Permission.GroupsWrite,
      Permission.ConversationsRead,
      Permission.ConversationsWrite,
      Permission.AuditRead,
      Permission.ChatUse,
    ],
    documentScopes: [
      DocumentScope.School,
      DocumentScope.AssignedSpaces,
      DocumentScope.OwnDocuments,
    ],
  },
  {
    code: RoleCode.Staff,
    name: 'Personnel',
    description: 'Personnel d’un établissement.',
    permissions: [
      Permission.DocumentsRead,
      Permission.SpacesRead,
      Permission.ChatUse,
    ],
    documentScopes: SCHOOL_MEMBER_SCOPES,
  },
  {
    code: RoleCode.Student,
    name: 'Étudiant',
    description: 'Étudiant d’un établissement.',
    permissions: [
      Permission.DocumentsRead,
      Permission.SpacesRead,
      Permission.ChatUse,
    ],
    documentScopes: SCHOOL_MEMBER_SCOPES,
  },
  {
    code: RoleCode.Guest,
    name: 'Invité',
    description:
      'Compte valide sans aucun droit documentaire tant qu’un administrateur ne lui en donne pas.',
    permissions: [
      Permission.DocumentsRead,
      Permission.SpacesRead,
      Permission.ChatUse,
    ],
    // Uniquement les documents partagés explicitement avec lui, son groupe ou son rôle.
    documentScopes: [DocumentScope.AssignedSpaces],
  },
];
