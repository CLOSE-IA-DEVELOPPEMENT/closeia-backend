import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppException, ErrorCode } from '../../common/filters/app-exception';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { SchoolsService } from '../schools/schools.service';
import { RolesService } from '../roles/roles.service';
import { UsersService } from '../users/users.service';
import { User, UserStatus } from '../users/entities/user.entity';
import { GoogleVerifierService } from './google-verifier.service';
import { SessionsService } from './sessions.service';
import { AuthService } from './auth.service';

describe('AuthService password login', () => {
  let service: AuthService;
  const schools = { resolveFromEmail: jest.fn(), allowedDomains: jest.fn() };
  const users = {
    findByEmailWithPassword: jest.fn(),
    findByIdWithPassword: jest.fn(),
    updateOwnPasswordHash: jest.fn(),
    getAccountProfile: jest.fn(),
    updateOwnAccountProfile: jest.fn(),
    registerFailedLogin: jest.fn(),
    registerSuccessfulLogin: jest.fn(),
    findExistingForGoogle: jest.fn(),
    findOrCreateFromGoogle: jest.fn(),
    getPasswordRecoveryTarget: jest.fn(),
    sendPasswordResetEmail: jest.fn(),
    sendGoogleRecoveryEmail: jest.fn(),
    resendInvitation: jest.fn(),
    setPasswordFromReset: jest.fn(),
  };
  const google = { verify: jest.fn(), exchangeCode: jest.fn() };
  const roles = { getUserAccess: jest.fn() };
  const sessions = { create: jest.fn(), revokeAll: jest.fn() };
  const jwt = {
    signAsync: jest.fn(),
    verifyAsync: jest.fn(),
    decode: jest.fn(),
  };

  const user = (passwordHash: string): User =>
    ({
      id: 'user-id',
      email: 'admin@school.example',
      firstName: 'Admin',
      lastName: 'School',
      avatarUrl: null,
      passwordHash,
      status: UserStatus.ACTIVE,
      schoolId: 'school-id',
      tokenVersion: 0,
      lockedUntil: null,
    }) as User;

  beforeEach(async () => {
    jest.clearAllMocks();
    schools.resolveFromEmail.mockResolvedValue({
      parsed: { email: 'admin@school.example' },
      school: { id: 'school-id' },
    });
    roles.getUserAccess.mockResolvedValue({
      isAdmin: true,
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.read'],
      documentScopes: ['SCHOOL'],
    });
    users.registerFailedLogin.mockResolvedValue(undefined);
    users.registerSuccessfulLogin.mockResolvedValue(undefined);
    sessions.revokeAll.mockResolvedValue(undefined);
    sessions.create.mockResolvedValue(undefined);
    jwt.signAsync.mockResolvedValue('signed-jwt');
    jwt.decode.mockReturnValue({ exp: Math.floor(Date.now() / 1000) + 3600 });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: SchoolsService, useValue: schools },
        { provide: UsersService, useValue: users },
        { provide: RolesService, useValue: roles },
        { provide: GoogleVerifierService, useValue: google },
        { provide: SessionsService, useValue: sessions },
        { provide: JwtService, useValue: jwt },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
            getOrThrow: () => 'https://web.closeia.example',
          },
        },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  it('authenticates an active administrator and creates a web session', async () => {
    const passwordHash = await argon2.hash('Strong-Admin-Pass-2026');
    users.findByEmailWithPassword.mockResolvedValue(user(passwordHash));

    const result = await service.loginWithPassword({
      email: 'ADMIN@school.example',
      password: 'Strong-Admin-Pass-2026',
      rememberMe: false,
    });

    expect(result.accessToken).toBe('signed-jwt');
    expect(result.user).toMatchObject({
      email: 'admin@school.example',
      roles: ['SCHOOL_ADMIN'],
    });
    expect(schools.resolveFromEmail).toHaveBeenCalledWith(
      'ADMIN@school.example',
    );
    expect(users.registerSuccessfulLogin).toHaveBeenCalledWith('user-id');
    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-id', client: 'web' }),
    );
  });

  it('rejects invalid credentials and records the failed attempt', async () => {
    const passwordHash = await argon2.hash('Correct-Password-2026');
    users.findByEmailWithPassword.mockResolvedValue(user(passwordHash));

    await expect(
      service.loginWithPassword({
        email: 'admin@school.example',
        password: 'Incorrect-Password-2026',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.registerFailedLogin).toHaveBeenCalledWith('user-id');
    expect(users.registerSuccessfulLogin).not.toHaveBeenCalled();
  });

  it('does not allow a non-administrator to use the web password login', async () => {
    const passwordHash = await argon2.hash('Strong-User-Pass-2026');
    users.findByEmailWithPassword.mockResolvedValue(user(passwordHash));
    roles.getUserAccess.mockResolvedValue({
      isAdmin: false,
      roles: ['STUDENT'],
      permissions: [],
      documentScopes: [],
    });

    await expect(
      service.loginWithPassword({
        email: 'admin@school.example',
        password: 'Strong-User-Pass-2026',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(users.registerSuccessfulLogin).not.toHaveBeenCalled();
  });

  it('returns account profile data without exposing a password hash', async () => {
    const profile = {
      id: 'user-id',
      email: 'admin@school.example',
      firstName: 'Admin',
      lastName: 'School',
      fullName: 'Admin School',
      avatarUrl: null,
      roles: [{ code: 'SCHOOL_ADMIN', name: 'Administrateur école' }],
      school: { id: 'school-id', name: 'École test' },
      status: UserStatus.ACTIVE,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      lastLoginAt: null,
      isGoogleConnected: true,
      hasPassword: true,
    };
    users.getAccountProfile.mockResolvedValue(profile);

    await expect(service.me('user-id')).resolves.toEqual(profile);
    expect(JSON.stringify(profile)).not.toContain('passwordHash');
  });

  it('changes the password, revokes prior sessions, and creates a replacement session', async () => {
    const passwordHash = await argon2.hash('Current-Admin-Password-2026');
    const existing = user(passwordHash);
    const updated = {
      ...existing,
      passwordHash: 'new-argon-hash',
      tokenVersion: 1,
    };
    users.findByIdWithPassword.mockResolvedValue(existing);
    users.updateOwnPasswordHash.mockResolvedValue(updated);
    sessions.revokeAll.mockResolvedValue(undefined);

    const result = await service.changeAccountPassword('user-id', {
      currentPassword: 'Current-Admin-Password-2026',
      newPassword: 'New-Admin-Password-2026',
    });

    expect(users.updateOwnPasswordHash).toHaveBeenCalledWith(
      'user-id',
      expect.any(String),
    );
    expect(sessions.revokeAll).toHaveBeenCalledWith(
      'user-id',
      'PASSWORD_CHANGED',
    );
    expect(result).toMatchObject({
      accessToken: 'signed-jwt',
      user: { email: 'admin@school.example' },
    });
  });

  it('rejects a password change when the current password is incorrect', async () => {
    const passwordHash = await argon2.hash('Current-Admin-Password-2026');
    users.findByIdWithPassword.mockResolvedValue(user(passwordHash));

    await expect(
      service.changeAccountPassword('user-id', {
        currentPassword: 'Incorrect-Admin-Password-2026',
        newPassword: 'New-Admin-Password-2026',
      }),
    ).rejects.toThrow('Le mot de passe actuel est incorrect.');
    expect(users.updateOwnPasswordHash).not.toHaveBeenCalled();
    expect(sessions.revokeAll).not.toHaveBeenCalled();
  });

  it('opens a mobile session only when the Google account already exists', async () => {
    google.verify.mockResolvedValue({
      sub: 'google-sub',
      email: 'student@school.example',
      hd: 'school.example',
      givenName: 'Ada',
      familyName: 'Lovelace',
    });
    schools.allowedDomains.mockResolvedValue(['school.example']);
    schools.resolveFromEmail.mockResolvedValue({
      parsed: {
        email: 'student@school.example',
        firstName: 'Ada',
        lastName: 'Lovelace',
      },
      school: { id: 'school-id', code: 'ISI' },
    });
    users.findExistingForGoogle.mockResolvedValue(user(''));
    roles.getUserAccess.mockResolvedValue({
      isAdmin: false,
      roles: ['STUDENT'],
      permissions: [],
      documentScopes: ['SCHOOL'],
    });

    const result = await service.loginWithGoogle({
      idToken: 'google-id-token',
      client: 'mobile',
    });

    expect(result.accessToken).toBe('signed-jwt');
    expect(users.findExistingForGoogle).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'student@school.example',
        sub: 'google-sub',
      }),
    );
    expect(users.findOrCreateFromGoogle).not.toHaveBeenCalled();
    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'user-id', client: 'mobile' }),
    );
  });

  it('refuses mobile Google login when the account does not exist yet', async () => {
    google.verify.mockResolvedValue({
      sub: 'google-sub',
      email: 'unknown@school.example',
      hd: 'school.example',
    });
    schools.allowedDomains.mockResolvedValue(['school.example']);
    schools.resolveFromEmail.mockResolvedValue({
      parsed: {
        email: 'unknown@school.example',
        firstName: 'In',
        lastName: 'Connu',
      },
      school: { id: 'school-id', code: 'ISI' },
    });
    users.findExistingForGoogle.mockResolvedValue(null);

    await expect(
      service.loginWithGoogle({ idToken: 'google-id-token', client: 'mobile' }),
    ).rejects.toBeInstanceOf(AppException);
    await expect(
      service.loginWithGoogle({ idToken: 'google-id-token', client: 'mobile' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: ErrorCode.AccountNotFound }),
    });
    expect(users.findOrCreateFromGoogle).not.toHaveBeenCalled();
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('sends a short-lived reset link to a local-password account', async () => {
    users.getPasswordRecoveryTarget.mockResolvedValue({
      id: 'target-user',
      email: 'admin@example.org',
      firstName: 'Admin',
      status: UserStatus.ACTIVE,
      tokenVersion: 3,
      hasLocalPassword: true,
    });

    await expect(
      service.sendAccountAccessEmail('target-user', { id: 'admin' } as never),
    ).resolves.toEqual({ sent: true });

    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 'target-user', ver: 3, purpose: 'password-reset' },
      { audience: 'closeia-password-reset', expiresIn: '30m' },
    );
    expect(users.sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'admin@example.org' }),
      'https://web.closeia.example/reset-password#token=signed-jwt',
    );
  });

  it('keeps invited accounts on the existing welcome-email flow', async () => {
    const actor = { id: 'admin' };
    users.getPasswordRecoveryTarget.mockResolvedValue({
      id: 'invited-user',
      status: UserStatus.INVITED,
      hasLocalPassword: false,
    });

    await service.sendAccountAccessEmail('invited-user', actor as never);

    expect(users.resendInvitation).toHaveBeenCalledWith('invited-user', actor);
    expect(users.sendGoogleRecoveryEmail).not.toHaveBeenCalled();
  });

  it('sends Google recovery instructions to accounts without a local password', async () => {
    const target = {
      id: 'google-user',
      status: UserStatus.ACTIVE,
      hasLocalPassword: false,
    };
    users.getPasswordRecoveryTarget.mockResolvedValue(target);

    await service.sendAccountAccessEmail('google-user', {
      id: 'admin',
    } as never);

    expect(users.sendGoogleRecoveryEmail).toHaveBeenCalledWith(target);
    expect(users.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('hashes the new password, revokes sessions and rejects reused reset tokens', async () => {
    jwt.verifyAsync.mockResolvedValue({
      sub: 'target-user',
      ver: 5,
      purpose: 'password-reset',
    });
    users.findByIdWithPassword.mockResolvedValue({
      id: 'target-user',
      passwordHash: 'old-hash',
      tokenVersion: 5,
    });

    await expect(
      service.resetPassword({
        token: 'signed-jwt',
        newPassword: 'Correct-Horse-42',
      }),
    ).resolves.toEqual({ reset: true });
    expect(jwt.verifyAsync).toHaveBeenCalledWith(
      'signed-jwt',
      expect.objectContaining({
        audience: 'closeia-password-reset',
        issuer: 'spacehub',
        algorithms: ['HS256'],
      }),
    );
    expect(users.setPasswordFromReset).toHaveBeenCalledWith(
      'target-user',
      5,
      expect.stringMatching(/^\$argon2id\$/),
    );
    expect(sessions.revokeAll).toHaveBeenCalledWith(
      'target-user',
      'PASSWORD_RESET',
    );

    users.findByIdWithPassword.mockResolvedValue({
      id: 'target-user',
      passwordHash: 'new-hash',
      tokenVersion: 6,
    });
    await expect(
      service.resetPassword({
        token: 'signed-jwt',
        newPassword: 'Another-Correct-42',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.setPasswordFromReset).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid and expired reset tokens', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('expired'));

    await expect(
      service.resetPassword({
        token: 'expired-jwt',
        newPassword: 'Correct-Horse-42',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.findByIdWithPassword).not.toHaveBeenCalled();
  });

  describe('forgotten password', () => {
    const flush = () => new Promise((resolve) => setImmediate(resolve));

    it('emails an administrator once, with the same answer for everybody', async () => {
      users.sendPasswordResetEmail.mockResolvedValue(undefined);
      users.findByEmailWithPassword.mockResolvedValue(user('hash'));
      const answer = service.requestPasswordReset({ email: ' Admin@School.example ' });
      service.requestPasswordReset({ email: 'admin@school.example' });
      await flush();
      expect(users.findByEmailWithPassword).toHaveBeenCalledWith('admin@school.example');
      expect(users.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
      expect(users.sendPasswordResetEmail).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'user-id' }),
        'https://web.closeia.example/reset-password#token=signed-jwt',
        true,
      );

      users.findByEmailWithPassword.mockResolvedValue(null);
      expect(service.requestPasswordReset({ email: 'x@y.z' })).toEqual(answer);
    });

    it('sends nothing to Google or suspended accounts', async () => {
      for (const account of [
        { ...user('hash'), passwordHash: null },
        { ...user('hash'), status: UserStatus.SUSPENDED },
      ]) {
        users.findByEmailWithPassword.mockResolvedValue(account);
        service.requestPasswordReset({ email: 'admin@school.example' });
        await flush();
      }
      expect(users.sendPasswordResetEmail).not.toHaveBeenCalled();
    });
  });
});
