import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Role } from './entities/role.entity';
import { RoleAssignment } from './entities/role-assignment.entity';
import { RolesService } from './roles.service';

describe('RolesService', () => {
  let service: RolesService;
  const assignments = { find: jest.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesService,
        { provide: getRepositoryToken(Role), useValue: {} },
        { provide: getRepositoryToken(RoleAssignment), useValue: assignments },
      ],
    }).compile();

    service = module.get<RolesService>(RolesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('access per school', () => {
    const user = { id: 'user', schoolId: 'home' };
    const row = (code: string, schoolId: string | null, permissions: string[]) => ({
      schoolId,
      role: { code, permissions, documentScopes: ['SCHOOL'] },
    });

    beforeEach(() => {
      assignments.find.mockResolvedValue([
        row('STAFF', 'home', ['spaces.read']),
        row('SCHOOL_ADMIN', 'second', ['spaces.write']),
      ]);
    });

    it('never lends the rights held in another school', async () => {
      expect(await service.getUserAccess(user)).toMatchObject({
        schoolId: 'home',
        roles: ['STAFF'],
        permissions: ['spaces.read'],
        isAdmin: false,
      });
      expect(
        await service.getUserAccess(user, { activeSchoolId: 'second' }),
      ).toMatchObject({ schoolId: 'second', roles: ['SCHOOL_ADMIN'], isAdmin: true });
    });

    it('goes back to the home school once the role elsewhere is removed', async () => {
      expect(
        await service.getUserAccess(user, { activeSchoolId: 'left' }),
      ).toMatchObject({ schoolId: 'home', roles: ['STAFF'] });
    });

    it('opens the portal in a school the person administers', async () => {
      expect(await service.getUserAccess(user, { preferAdmin: true })).toMatchObject({
        schoolId: 'second',
        isAdmin: true,
      });
    });

    it('keeps the platform administrator role everywhere', async () => {
      assignments.find.mockResolvedValue([row('PLATFORM_ADMIN', null, ['roles.write'])]);
      expect(
        await service.getUserAccess({ id: 'user', schoolId: null }),
      ).toMatchObject({ isAdmin: true, schoolId: null });
    });
  });
});
