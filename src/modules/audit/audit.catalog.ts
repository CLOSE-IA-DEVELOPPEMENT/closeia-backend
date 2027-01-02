export interface AuditedRoute {
  action: string;
  resourceType: string;
  /** Paramètre d'URL qui identifie la ressource (« id » par défaut). */
  idParam?: string;
}

/**
 * Routes journalisées, clé « MÉTHODE /chemin » sans le préfixe global.
 * Une nouvelle route sensible doit être ajoutée ici pour apparaître dans le journal.
 * Les échanges privés avec l'assistant et les notifications en sont exclus.
 */
export const AUDITED_ROUTES: Readonly<Record<string, AuditedRoute>> = {
  'POST /auth/login': { action: 'auth.login', resourceType: 'session' },
  'POST /auth/google': { action: 'auth.login', resourceType: 'session' },
  'POST /auth/google/code': { action: 'auth.login', resourceType: 'session' },
  'POST /auth/logout': { action: 'auth.logout', resourceType: 'session' },
  'POST /auth/logout-all': { action: 'auth.logout_all', resourceType: 'session' },
  'POST /auth/password-reset': { action: 'auth.password_reset', resourceType: 'account' },
  'POST /auth/password-forgot': { action: 'auth.password_forgot', resourceType: 'account' },
  'PUT /auth/school': { action: 'auth.school_switch', resourceType: 'session' },
  'PATCH /auth/password': { action: 'auth.password_change', resourceType: 'account' },
  'PATCH /auth/profile': { action: 'auth.profile_update', resourceType: 'account' },
  'POST /auth/profile/photo': { action: 'auth.photo_update', resourceType: 'account' },
  'DELETE /auth/profile/photo': { action: 'auth.photo_delete', resourceType: 'account' },
  'POST /auth/users/:id/access-email': { action: 'users.access_email', resourceType: 'user' },

  'POST /users': { action: 'users.create', resourceType: 'user' },
  'POST /users/import': { action: 'users.import', resourceType: 'user' },
  'PATCH /users/:id': { action: 'users.update', resourceType: 'user' },
  'PATCH /users/:id/status': { action: 'users.status', resourceType: 'user' },
  'POST /users/:id/resend-invitation': { action: 'users.resend_invitation', resourceType: 'user' },
  'DELETE /users/:id': { action: 'users.delete', resourceType: 'user' },

  'POST /etablissements': { action: 'schools.create', resourceType: 'school' },
  'PATCH /etablissements/:id': { action: 'schools.update', resourceType: 'school' },
  'PATCH /etablissements/:id/statut': { action: 'schools.status', resourceType: 'school' },
  'POST /etablissements/:id/logo': { action: 'schools.logo_update', resourceType: 'school' },
  'DELETE /etablissements/:id/logo': { action: 'schools.logo_delete', resourceType: 'school' },
  'DELETE /etablissements/:id': { action: 'schools.delete', resourceType: 'school' },

  'POST /roles': { action: 'roles.create', resourceType: 'role' },
  'PATCH /roles/:id': { action: 'roles.update', resourceType: 'role' },
  'DELETE /roles/:id': { action: 'roles.delete', resourceType: 'role' },
  'POST /assignments': { action: 'assignments.create', resourceType: 'assignment' },
  'DELETE /assignments/:id': { action: 'assignments.delete', resourceType: 'assignment' },

  'POST /groups': { action: 'groups.create', resourceType: 'group' },
  'PATCH /groups/:id': { action: 'groups.update', resourceType: 'group' },
  'DELETE /groups/:id': { action: 'groups.delete', resourceType: 'group' },
  'POST /groups/:id/members': { action: 'groups.member_add', resourceType: 'group' },
  'POST /groups/:id/members/import': { action: 'groups.member_import', resourceType: 'group' },
  'PUT /groups/users/:userId': { action: 'groups.user_set', resourceType: 'user', idParam: 'userId' },
  'DELETE /groups/:id/members/:userId': { action: 'groups.member_remove', resourceType: 'group' },

  'POST /spaces': { action: 'spaces.create', resourceType: 'space' },
  'PATCH /spaces/:id': { action: 'spaces.update', resourceType: 'space' },
  'DELETE /spaces/:id': { action: 'spaces.delete', resourceType: 'space' },
  'POST /spaces/:spaceId/sources': { action: 'sources.create', resourceType: 'source', idParam: 'sourceId' },
  'POST /spaces/:spaceId/sources/:sourceId/replace': { action: 'sources.replace', resourceType: 'source', idParam: 'sourceId' },
  'POST /spaces/:spaceId/sources/:sourceId/retry': { action: 'sources.retry', resourceType: 'source', idParam: 'sourceId' },
  'PATCH /spaces/:spaceId/sources/:sourceId': { action: 'sources.update', resourceType: 'source', idParam: 'sourceId' },
  'DELETE /spaces/:spaceId/sources/:sourceId': { action: 'sources.delete', resourceType: 'source', idParam: 'sourceId' },
  'GET /spaces/:spaceId/sources/:sourceId/download': { action: 'sources.download', resourceType: 'source', idParam: 'sourceId' },

  'POST /spaces/:spaceId/equipments': { action: 'equipments.create', resourceType: 'equipment' },
  'PATCH /equipments/:id': { action: 'equipments.update', resourceType: 'equipment' },
  'DELETE /equipments/:id': { action: 'equipments.delete', resourceType: 'equipment' },
  'POST /interventions/:id/complete': { action: 'interventions.complete', resourceType: 'intervention' },
  'POST /ar/places': { action: 'ar_places.create', resourceType: 'ar_place' },
  'PATCH /ar/places/:id': { action: 'ar_places.update', resourceType: 'ar_place' },
  'DELETE /ar/places/:id': { action: 'ar_places.delete', resourceType: 'ar_place' },

  'PATCH /admin/conversations/reports/:id': { action: 'reports.handle', resourceType: 'report' },
  'DELETE /admin/conversations/reports/:id': { action: 'reports.dismiss', resourceType: 'report' },
  'PUT /admin/ai-models/current': { action: 'ai_models.change', resourceType: 'ai_model' },
  'GET /audit/export': { action: 'audit.export', resourceType: 'audit' },
  'GET /dashboard/export': { action: 'dashboard.export', resourceType: 'dashboard' },
};

/** Trace écrite par InfectedFileInterceptor, quelle que soit la route qui a reçu le fichier. */
export const INFECTED_FILE_ACTION = 'files.infected';

export const AUDIT_ACTIONS: readonly string[] = [
  ...new Set(Object.values(AUDITED_ROUTES).map((route) => route.action)),
  INFECTED_FILE_ACTION,
];

export const findAuditedRoute = (
  method: string,
  path: string,
): AuditedRoute | undefined =>
  AUDITED_ROUTES[
    `${method.toUpperCase()} ${path.replace(/^\/api(?=\/)/, '').replace(/\/+$/, '')}`
  ];
