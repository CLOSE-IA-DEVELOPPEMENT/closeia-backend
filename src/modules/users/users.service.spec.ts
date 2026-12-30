import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { User, UserStatus } from './entities/user.entity';
import { RolesService } from '../roles/roles.service';
import { UsersService } from './users.service';
import { School } from '../schools/entities/school.entity';
import { SchoolDomain } from '../schools/entities/school-domain.entity';
import { WelcomeEmailService } from './welcome-email.service';
import { UserImportService } from './user-import.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('UsersService', () => {
  let service: UsersService;
  const userRepository = {
    createQueryBuilder: jest.fn(),
    delete: jest.fn(),
    findOne: jest.fn(),
    findOneBy: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
  };
  const queryBuilder = {
    addSelect: jest.fn(),
    where: jest.fn(),
    getOne: jest.fn(),
  };
  const rolesService = { assertAssignableRole: jest.fn() };
  const welcomeEmail = { sendWelcome: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    queryBuilder.addSelect.mockReturnThis();
    queryBuilder.where.mockReturnThis();
    userRepository.createQueryBuilder.mockReturnValue(queryBuilder);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: getRepositoryToken(School), useValue: {} },
        { provide: getRepositoryToken(SchoolDomain), useValue: {} },
        { provide: getDataSourceToken(), useValue: {} },
        { provide: RolesService, useValue: rolesService },
        { provide: WelcomeEmailService, useValue: welcomeEmail },
        { provide: UserImportService, useValue: { parseFile: jest.fn() } },
        {
          provide: NotificationsService,
          useValue: { createForUser: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('requires a password before creating a school administrator', async () => {
    rolesService.assertAssignableRole.mockResolvedValue({
      code: 'SCHOOL_ADMIN',
      name: 'Administrateur école',
    } as never);

    await expect(
      service.createAdminUser(
        {
          email: 'admin@school-a.example',
          firstName: 'Admin',
          lastName: 'School',
          schoolId: 'school-a',
          roleCode: 'SCHOOL_ADMIN',
        },
        {
          id: 'creator',
          email: 'creator@school-a.example',
          schoolId: 'school-a',
          roles: ['SCHOOL_ADMIN'],
          permissions: ['users.write'],
          documentScopes: ['SCHOOL'],
          sessionId: 'session',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  describe('informations des étudiants', () => {
    const actor = {
      id: 'creator',
      email: 'creator@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.write'],
      documentScopes: ['SCHOOL'],
      sessionId: 'session',
    };
    const base = {
      email: 'marie.ngo@school-a.example',
      firstName: 'Marie',
      lastName: 'Ngo',
      schoolId: 'school-a',
    };
    const create = (roleCode: string, info: object) => {
      rolesService.assertAssignableRole.mockResolvedValue({
        code: roleCode,
        name: roleCode,
      } as never);
      return service.createAdminUser({ ...base, roleCode, ...info }, actor);
    };

    it.each([
      ['matricule manquant', 'STUDENT', { className: '3e A', languageSection: 'FRANCOPHONE' }, /matricule est obligatoire/],
      ['matricule mal formé', 'STUDENT', { matricule: 'A B', className: '3e A', languageSection: 'FRANCOPHONE' }, /lettres, des chiffres/],
      ['matricule pour un non-étudiant', 'STAFF', { matricule: '24G001' }, /que les étudiants/],
      ['classe manquante', 'STUDENT', { matricule: '24G001', languageSection: 'FRANCOPHONE' }, /classe est obligatoire/],
      ['section manquante', 'STUDENT', { matricule: '24G001', className: '3e A' }, /francophone ou anglophone/],
      ['section inconnue', 'STUDENT', { matricule: '24G001', className: '3e A', languageSection: 'BILINGUE' }, /francophone ou anglophone/],
      ['classe trop longue', 'STUDENT', { matricule: '24G001', className: 'x'.repeat(51), languageSection: 'ANGLOPHONE' }, /50 caractères/],
      ['classe pour un non-étudiant', 'STAFF', { className: '3e A' }, /que les étudiants/],
    ])('refuse : %s', async (_label, roleCode, info, message) => {
      await expect(create(roleCode, info)).rejects.toThrow(message);
    });

    it('modifie la classe d’un étudiant et refuse celle d’un autre rôle', async () => {
      const user = {
        id: 'u1',
        schoolId: 'school-a',
        matricule: null,
        className: '3e A',
        languageSection: 'FRANCOPHONE',
      };
      userRepository.findOneBy.mockResolvedValue(user);
      userRepository.findOne.mockResolvedValue({
        ...user,
        assignments: [{ role: { code: 'STUDENT', name: 'Étudiant' } }],
      });
      await service.updateAdminUser('u1', { className: '2nde C' }, actor);
      expect(userRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ className: '2nde C', languageSection: 'FRANCOPHONE' }),
      );

      userRepository.save.mockClear();
      userRepository.findOne.mockResolvedValue({
        ...user,
        assignments: [{ role: { code: 'STAFF', name: 'Personnel' } }],
      });
      await expect(
        service.updateAdminUser('u1', { className: '2nde C' }, actor),
      ).rejects.toThrow(/que les étudiants/);
      expect(userRepository.save).not.toHaveBeenCalled();
    });
  });

  it('resends a welcome invitation only to invited users in the administrator scope', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'target-user',
      email: 'student@school-a.example',
      firstName: 'Étudiant',
      lastName: 'Test',
      status: UserStatus.INVITED,
      schoolId: 'school-a',
      school: { name: 'Établissement A' },
      assignments: [{ role: { code: 'STUDENT', name: 'Étudiant' } }],
    });
    const actor = {
      id: 'school-admin',
      email: 'admin@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.write'],
      documentScopes: ['SCHOOL'],
      sessionId: 'session',
    };

    await expect(
      service.resendInvitation('target-user', actor),
    ).resolves.toEqual({
      sent: true,
    });
    expect(welcomeEmail.sendWelcome).toHaveBeenCalledWith({
      email: 'student@school-a.example',
      firstName: 'Étudiant',
      lastName: 'Test',
      roleCode: 'STUDENT',
      roleName: 'Étudiant',
      schoolName: 'Établissement A',
    });
  });

  it('does not send an invitation to a user who is no longer invited', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'target-user',
      email: 'student@school-a.example',
      firstName: 'Étudiant',
      lastName: 'Test',
      status: UserStatus.ACTIVE,
      schoolId: 'school-a',
      school: { name: 'Établissement A' },
      assignments: [{ role: { code: 'STUDENT', name: 'Étudiant' } }],
    });

    await expect(
      service.resendInvitation('target-user', {
        id: 'platform-admin',
        email: 'admin@example.org',
        schoolId: null,
        roles: ['PLATFORM_ADMIN'],
        permissions: ['users.write'],
        documentScopes: ['PLATFORM'],
        sessionId: 'session',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(welcomeEmail.sendWelcome).not.toHaveBeenCalled();
  });

  it('returns recovery details without exposing the stored password hash', async () => {
    queryBuilder.getOne.mockResolvedValue({
      id: 'target-user',
      email: 'admin@example.org',
      firstName: 'Admin',
      lastName: 'User',
      status: UserStatus.ACTIVE,
      tokenVersion: 4,
      passwordHash: 'argon-hash',
      schoolId: null,
    });

    await expect(
      service.getPasswordRecoveryTarget('target-user', {
        id: 'platform-admin',
        email: 'platform@example.org',
        schoolId: null,
        roles: ['PLATFORM_ADMIN'],
        permissions: ['users.write'],
        documentScopes: ['PLATFORM'],
        sessionId: 'session',
      }),
    ).resolves.toEqual({
      id: 'target-user',
      email: 'admin@example.org',
      firstName: 'Admin',
      lastName: 'User',
      status: UserStatus.ACTIVE,
      tokenVersion: 4,
      hasLocalPassword: true,
    });
    expect(queryBuilder.addSelect).toHaveBeenCalledWith('user.passwordHash');
  });

  it('updates a reset password only when the reset token version still matches', async () => {
    userRepository.update.mockResolvedValue({ affected: 1 });

    await expect(
      service.setPasswordFromReset('target-user', 4, 'new-argon-hash'),
    ).resolves.toBeUndefined();
    expect(userRepository.update).toHaveBeenCalledWith(
      { id: 'target-user', tokenVersion: 4 },
      {
        passwordHash: 'new-argon-hash',
        tokenVersion: 5,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    );

    userRepository.update.mockResolvedValue({ affected: 0 });
    await expect(
      service.setPasswordFromReset('target-user', 4, 'another-hash'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not resend an invitation outside the administrator school scope', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'target-user',
      email: 'student@school-b.example',
      status: UserStatus.INVITED,
      schoolId: 'school-b',
    });

    await expect(
      service.resendInvitation('target-user', {
        id: 'school-admin',
        email: 'admin@school-a.example',
        schoolId: 'school-a',
        roles: ['SCHOOL_ADMIN'],
        permissions: ['users.write'],
        documentScopes: ['SCHOOL'],
        sessionId: 'session',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(welcomeEmail.sendWelcome).not.toHaveBeenCalled();
  });

  it('does not expose users from another school to school administrators', async () => {
    userRepository.findOne.mockResolvedValue({
      id: 'target-user',
      schoolId: 'school-b',
    });
    const actor = {
      id: 'school-admin',
      email: 'admin@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.read'],
      sessionId: 'session',
    };

    await expect(
      service.findAdminUser('target-user', actor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not allow administrators to suspend their own account', async () => {
    userRepository.findOneBy.mockResolvedValue({
      id: 'school-admin',
      schoolId: 'school-a',
      status: UserStatus.ACTIVE,
      tokenVersion: 0,
    });
    const actor = {
      id: 'school-admin',
      email: 'admin@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.write'],
      sessionId: 'session',
    };

    await expect(
      service.setAdminUserStatus('school-admin', UserStatus.SUSPENDED, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not allow administrators to delete their own account', async () => {
    userRepository.findOneBy.mockResolvedValue({
      id: 'school-admin',
      schoolId: 'school-a',
      status: UserStatus.ACTIVE,
    });
    const actor = {
      id: 'school-admin',
      email: 'admin@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.write'],
      sessionId: 'session',
    };

    await expect(
      service.removeAdminUser('school-admin', actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(userRepository.delete).not.toHaveBeenCalled();
  });

  it('deletes a user within the administrator school scope', async () => {
    userRepository.findOneBy.mockResolvedValue({
      id: 'target-user',
      schoolId: 'school-a',
    });
    userRepository.delete.mockResolvedValue({ affected: 1 });
    const actor = {
      id: 'school-admin',
      email: 'admin@school-a.example',
      schoolId: 'school-a',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['users.write'],
      sessionId: 'session',
    };

    await expect(
      service.removeAdminUser('target-user', actor),
    ).resolves.toBeUndefined();
    expect(userRepository.delete).toHaveBeenCalledWith({ id: 'target-user' });
  });
});
