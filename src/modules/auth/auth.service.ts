import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { AppException, ErrorCode } from '../../common/filters/app-exception';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { RequestMeta } from '../../common/decorators/request-meta.decorator';
import { SchoolsService } from '../schools/schools.service';
import { UsersService } from '../users/users.service';
import { publicPhotoUrl } from '../users/profile-photo';
import { RolesService, UserAccess } from '../roles/roles.service';
import { User, UserStatus } from '../users/entities/user.entity';
import {
  GoogleVerifierService,
  VerifiedGoogleProfile,
} from './google-verifier.service';
import { SessionsService } from './sessions.service';
import { GoogleLoginDto } from './dto/google-login.dto';
import { GoogleCodeLoginDto } from './dto/google-code-login.dto';
import { PasswordLoginDto } from './dto/password-login.dto';
import { ChangeAccountPasswordDto } from './dto/change-account-password.dto';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  ClientKind,
  JwtPayload,
  SessionContext,
  SessionResponse,
  SessionUser,
} from './auth.types';
import { JWT_ISSUER } from './auth.constants';

const PASSWORD_RESET_AUDIENCE = 'closeia-password-reset';
/** Un seul e-mail « mot de passe oublié » par compte sur cette durée. */
const RESET_COOLDOWN_MS = 2 * 60_000;

interface PasswordResetPayload {
  sub: string;
  ver: number;
  purpose: 'password-reset';
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private dummyHash?: Promise<string>;
  private readonly lastResetRequest = new Map<string, number>();

  constructor(
    private readonly schools: SchoolsService,
    private readonly users: UsersService,
    private readonly roles: RolesService,
    private readonly google: GoogleVerifierService,
    private readonly sessions: SessionsService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  /** Jeton d'identité Google (application mobile). */
  async loginWithGoogle(
    dto: GoogleLoginDto,
    meta: RequestMeta = {},
  ): Promise<SessionResponse> {
    const profile = await this.google.verify(dto.idToken);
    return this.completeGoogleLogin(profile, dto.client ?? 'web', false, meta);
  }

  /** Code d'autorisation Google (portail web, bouton personnalisé). */
  async loginWithGoogleCode(
    dto: GoogleCodeLoginDto,
    meta: RequestMeta = {},
  ): Promise<SessionResponse> {
    const profile = await this.google.exchangeCode(dto.code);
    return this.completeGoogleLogin(
      profile,
      dto.client ?? 'web',
      dto.rememberMe ?? false,
      meta,
    );
  }

  async loginWithPassword(
    dto: PasswordLoginDto,
    meta: RequestMeta = {},
  ): Promise<SessionResponse> {
    const invalid = () => new UnauthorizedException('Identifiants invalides.');

    let email: string;
    try {
      email = (await this.schools.resolveFromEmail(dto.email)).parsed.email;
    } catch {
      await this.burnHash(dto.password);
      throw invalid();
    }

    const user = await this.users.findByEmailWithPassword(email);
    if (!user?.passwordHash) {
      await this.burnHash(dto.password);
      throw invalid();
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const minutes = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000),
      );
      throw new HttpException(
        `Trop de tentatives. Réessayez dans ${minutes} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await argon2
      .verify(user.passwordHash, dto.password)
      .catch(() => false);
    if (!valid) {
      await this.users.registerFailedLogin(user.id);
      this.logger.warn(`Échec de connexion : ${email}`);
      throw invalid();
    }

    this.assertAccountActive(user);
    const access = await this.roles.getUserAccess(user, { preferAdmin: true });
    if (!access.isAdmin) {
      throw new ForbiddenException(
        'La connexion par mot de passe est réservée aux administrateurs.',
      );
    }

    await this.users.registerSuccessfulLogin(user.id);
    this.logger.log(`Connexion administrateur : ${user.email}`);
    return this.buildSession(user, access, dto.rememberMe ?? false, {
      client: 'web',
      ...meta,
    });
  }

  async me(actor: AuthenticatedUser) {
    return this.users.getAccountProfile(actor.id, actor.schoolId);
  }

  /** Écoles entre lesquelles la personne connectée peut passer. */
  async listSchools(actor: AuthenticatedUser) {
    const session = await this.sessions.findActive(actor.sessionId, actor.id);
    const schools = await this.roles.listUserSchools(actor.id, session?.client === 'web');
    return schools.map((school) => ({ ...school, current: school.id === actor.schoolId }));
  }

  /** Change l'école de la session en cours. Les autres appareils ne changent pas. */
  async switchSchool(schoolId: string, actor: AuthenticatedUser): Promise<SessionUser> {
    const schools = await this.listSchools(actor);
    if (!schools.some((school) => school.id === schoolId)) {
      throw new ForbiddenException('Vous n’avez pas accès à cet établissement.');
    }
    const user = await this.users.findById(actor.id);
    if (!user) throw new UnauthorizedException('Session invalide ou expirée.');
    await this.sessions.setActiveSchool(actor.sessionId, actor.id, schoolId);
    return this.toSessionUser(
      user,
      await this.roles.getUserAccess(user, { activeSchoolId: schoolId }),
    );
  }

  /**
   * Mot de passe oublié. La réponse est toujours la même, et l'envoi se fait en arrière-plan :
   * impossible de deviner si un compte existe, ni par le message ni par le temps de réponse.
   */
  requestPasswordReset(dto: ForgotPasswordDto): { requested: true } {
    void this.sendOwnPasswordReset(dto.email).catch((error: unknown) =>
      this.logger.error(
        'Envoi du lien de réinitialisation impossible.',
        error instanceof Error ? error.stack : String(error),
      ),
    );
    return { requested: true };
  }

  private async sendOwnPasswordReset(rawEmail: string): Promise<void> {
    const user = await this.users.findByEmailWithPassword(rawEmail.trim().toLowerCase());
    // Seuls les administrateurs ont un mot de passe ; les autres passent par Google.
    if (!user?.passwordHash || user.status !== UserStatus.ACTIVE) return;
    const now = Date.now();
    if (now - (this.lastResetRequest.get(user.id) ?? 0) < RESET_COOLDOWN_MS) return;
    this.lastResetRequest.set(user.id, now);
    await this.users.sendPasswordResetEmail(user, await this.passwordResetUrl(user), true);
  }

  private async passwordResetUrl(
    target: Pick<User, 'id' | 'tokenVersion'>,
  ): Promise<string> {
    const token = await this.jwt.signAsync(
      { sub: target.id, ver: target.tokenVersion, purpose: 'password-reset' },
      { audience: PASSWORD_RESET_AUDIENCE, expiresIn: '30m' },
    );
    const url = new URL('/reset-password', this.config.getOrThrow<string>('FRONTEND_URL'));
    url.hash = new URLSearchParams({ token }).toString();
    return url.toString();
  }

  async sendAccountAccessEmail(
    userId: string,
    actor: AuthenticatedUser,
  ): Promise<{ sent: true }> {
    const target = await this.users.getPasswordRecoveryTarget(userId, actor);
    if (target.hasLocalPassword) {
      await this.users.sendPasswordResetEmail(target, await this.passwordResetUrl(target));
    } else if (target.status === UserStatus.INVITED) {
      await this.users.resendInvitation(userId, actor);
    } else {
      await this.users.sendGoogleRecoveryEmail(target);
    }
    return { sent: true };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ reset: true }> {
    let payload: PasswordResetPayload;
    try {
      payload = await this.jwt.verifyAsync<PasswordResetPayload>(dto.token, {
        audience: PASSWORD_RESET_AUDIENCE,
        issuer: JWT_ISSUER,
        algorithms: ['HS256'],
      });
    } catch {
      throw new BadRequestException(
        'Ce lien de réinitialisation est invalide ou a expiré.',
      );
    }
    if (
      payload.purpose !== 'password-reset' ||
      typeof payload.sub !== 'string' ||
      !Number.isInteger(payload.ver)
    ) {
      throw new BadRequestException(
        'Ce lien de réinitialisation est invalide ou a expiré.',
      );
    }

    const user = await this.users.findByIdWithPassword(payload.sub);
    if (!user || !user.passwordHash || user.tokenVersion !== payload.ver) {
      throw new BadRequestException(
        'Ce lien de réinitialisation est invalide ou a déjà été utilisé.',
      );
    }
    const passwordHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
    });
    await this.users.setPasswordFromReset(user.id, payload.ver, passwordHash);
    await this.sessions.revokeAll(user.id, 'PASSWORD_RESET');
    this.logger.log(`Mot de passe réinitialisé pour le compte ${user.id}.`);
    return { reset: true };
  }

  async updateAccountProfile(actor: AuthenticatedUser, dto: UpdateAccountProfileDto) {
    return this.users.updateOwnAccountProfile(actor.id, dto, actor.schoolId);
  }

  async changeAccountPassword(
    userId: string,
    dto: ChangeAccountPasswordDto,
    meta: RequestMeta = {},
  ): Promise<SessionResponse> {
    const user = await this.users.findByIdWithPassword(userId);
    if (!user) throw new UnauthorizedException('Session invalide ou expirée.');
    if (!user.passwordHash) {
      throw new BadRequestException(
        'Ce compte utilise Google Workspace. Le mot de passe est géré par Google.',
      );
    }

    const currentPasswordMatches = await argon2
      .verify(user.passwordHash, dto.currentPassword)
      .catch(() => false);
    if (!currentPasswordMatches) {
      throw new BadRequestException('Le mot de passe actuel est incorrect.');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'Le nouveau mot de passe doit être différent du mot de passe actuel.',
      );
    }

    const passwordHash = await argon2.hash(dto.newPassword, {
      type: argon2.argon2id,
    });
    const updatedUser = await this.users.updateOwnPasswordHash(
      userId,
      passwordHash,
    );
    await this.sessions.revokeAll(userId, 'PASSWORD_CHANGED');
    const access = await this.roles.getUserAccess(updatedUser, { preferAdmin: true });
    return this.buildSession(updatedUser, access, false, {
      client: 'web',
      ...meta,
    });
  }

  /** Ferme la session courante uniquement (les autres appareils restent connectés). */
  async logout(userId: string, sessionId: string): Promise<void> {
    await this.sessions.revoke(sessionId, userId, 'LOGOUT');
    this.logger.log(
      `Déconnexion : utilisateur ${userId}, session ${sessionId}`,
    );
  }

  /** Ferme toutes les sessions de l'utilisateur, sur tous ses appareils. */
  async logoutAll(userId: string): Promise<void> {
    await this.sessions.revokeAll(userId, 'LOGOUT_ALL');
    await this.users.bumpTokenVersion(userId); // seconde barrière : tout jeton déjà émis devient invalide
    this.logger.log(
      `Déconnexion de tous les appareils : utilisateur ${userId}`,
    );
  }

  // ---------- internes ----------

  private async completeGoogleLogin(
    profile: VerifiedGoogleProfile,
    client: ClientKind,
    rememberMe: boolean,
    meta: RequestMeta,
  ): Promise<SessionResponse> {
    // 1) syntaxe prenom.nom@domaine + établissement déduit du domaine (exact)
    const { parsed, school } = await this.schools.resolveFromEmail(
      profile.email,
    );

    // 2) compte Google Workspace d'un domaine autorisé (les Gmail personnels n'ont pas de « hd »)
    const allowed = await this.schools.allowedDomains();
    if (!profile.hd || !allowed.includes(profile.hd)) {
      this.logger.warn(
        `Connexion Google refusée (hd=${profile.hd ?? 'aucun'}) : ${parsed.email}`,
      );
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.GoogleWorkspaceRequired,
        'Utilisez le compte Google de votre établissement.',
        { email: parsed.email },
      );
    }

    const profileInput = {
      sub: profile.sub,
      email: parsed.email,
      firstName: profile.givenName ?? parsed.firstName,
      lastName: profile.familyName ?? parsed.lastName,
      avatarUrl: profile.picture,
      schoolId: school.id,
    };

    // Mobile : accès uniquement si le compte a déjà été créé par l'établissement.
    // Portail web : création à la première connexion, sans droit documentaire (rôle Invité).
    const user =
      client === 'mobile'
        ? await this.users.findExistingForGoogle(profileInput)
        : await this.users.findOrCreateFromGoogle(profileInput);
    if (!user) {
      this.logger.warn(
        `Connexion mobile refusée, compte absent : ${parsed.email}`,
      );
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.AccountNotFound,
        'Ce compte n’existe pas encore. Contactez votre établissement.',
        { email: parsed.email },
      );
    }
    this.assertAccountActive(user);

    const access = await this.roles.getUserAccess(user, {
      preferAdmin: client === 'web',
    });
    if (client === 'web' && !access.isAdmin) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.AdminOnlyPortal,
        'Le portail web est réservé aux administrateurs.',
        { email: user.email },
      );
    }

    await this.users.registerSuccessfulLogin(user.id);
    this.logger.log(
      `Connexion Google : ${user.email} [${school.code}] (${client})`,
    );
    return this.buildSession(user, access, rememberMe, { client, ...meta });
  }

  private assertAccountActive(user: User): void {
    if (user.status === UserStatus.SUSPENDED) {
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.AccountSuspended,
        'Ce compte est suspendu. Contactez un administrateur.',
        { email: user.email },
      );
    }
  }

  /** Dépense le même temps de calcul qu'une vraie vérification (anti énumération de comptes). */
  private async burnHash(password: string): Promise<void> {
    this.dummyHash ??= argon2.hash('spacehub-dummy-password', {
      type: argon2.argon2id,
    });
    await argon2.verify(await this.dummyHash, password).catch(() => false);
  }

  /** Crée la session en base, puis émet un jeton qui la référence (claim « jti »). */
  private async buildSession(
    user: User,
    access: UserAccess,
    rememberMe: boolean,
    ctx: SessionContext,
  ): Promise<SessionResponse> {
    const sessionId = randomUUID();
    const payload: Omit<JwtPayload, 'jti'> = {
      sub: user.id,
      email: user.email,
      ver: user.tokenVersion,
    };
    const options: JwtSignOptions = { jwtid: sessionId };
    if (rememberMe) {
      options.expiresIn = this.config.get<string>(
        'JWT_REMEMBER_EXPIRES_IN',
        '7d',
      ) as JwtSignOptions['expiresIn'];
    }

    const accessToken = await this.jwt.signAsync(payload, options);
    const { exp } = this.jwt.decode(accessToken) as { exp: number };

    await this.sessions.create({
      id: sessionId,
      userId: user.id,
      client: ctx.client,
      expiresAt: new Date(exp * 1000),
      userAgent: ctx.userAgent,
      ip: ctx.ip,
      activeSchoolId: access.schoolId === user.schoolId ? null : access.schoolId,
    });

    return { accessToken, user: this.toSessionUser(user, access) };
  }

  private toSessionUser(user: User, access: UserAccess): SessionUser {
    return {
      id: user.id,
      email: user.email,
      fullName: `${user.firstName} ${user.lastName}`.trim(),
      avatarUrl: publicPhotoUrl(user.avatarUrl) ?? undefined,
      roles: access.roles,
      permissions: access.permissions,
      documentScopes: access.documentScopes,
      schoolId: access.schoolId ?? undefined,
    };
  }
}
