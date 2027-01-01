import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Role } from './entities/role.entity';
import { RoleAssignment } from './entities/role-assignment.entity';
import type { User } from '../users/entities/user.entity';
import { assignRole, ensureDefaultRoles } from './roles.bootstrap';
import { ADMIN_ROLE_CODES, DocumentScope, RoleCode } from './roles.constants';

export interface UserAccess {
  roles: string[];
  permissions: string[];
  documentScopes: DocumentScope[];
  isAdmin: boolean;
  /** École dans laquelle ces droits s'exercent. */
  schoolId: string | null;
}

export interface AccessOptions {
  /** École choisie pour la session ; ignorée si la personne n'y a plus de rôle. */
  activeSchoolId?: string | null;
  /** Portail web : à défaut de droits d'administration ici, prendre une école où elle en a. */
  preferAdmin?: boolean;
}

@Injectable()
export class RolesService implements OnModuleInit {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(RoleAssignment)
    private readonly assignments: Repository<RoleAssignment>,
  ) {}

  /** Garantit que les rôles par défaut existent, même si le seed n'a pas été lancé. */
  async onModuleInit(): Promise<void> {
    try {
      await ensureDefaultRoles(this.roles.manager);
    } catch (err) {
      this.logger.error(
        'Vérification des rôles impossible. Les migrations ont-elles été exécutées (npm run migration:run) ?',
        err instanceof Error ? err.stack : String(err),
      );
    }
  }

  assign(
    userId: string,
    roleCode: string,
    schoolId: string | null = null,
    em?: EntityManager,
  ) {
    return assignRole(
      em ?? this.assignments.manager,
      userId,
      roleCode,
      schoolId,
    );
  }

  async listAssignableRoles(actor: AuthenticatedUser) {
    const roles = await this.roles.find({ order: { name: 'ASC' } });
    return roles
      .filter((role) => this.canAssignRole(role, actor))
      .map(({ code, name, description }) => ({ code, name, description }));
  }

  async assertAssignableRole(
    roleCode: string,
    actor: AuthenticatedUser,
  ): Promise<Role> {
    const role = await this.roles.findOneBy({ code: roleCode });
    if (!role)
      throw new NotFoundException('Le rôle sélectionné est introuvable.');
    if (!this.canAssignRole(role, actor)) {
      throw new ForbiddenException('Vous ne pouvez pas attribuer ce rôle.');
    }
    return role;
  }

  private canAssignRole(
    role: Pick<Role, 'code' | 'permissions' | 'documentScopes'>,
    actor: AuthenticatedUser,
  ): boolean {
    if (role.code === RoleCode.PlatformAdmin) {
      return actor.roles.includes(RoleCode.PlatformAdmin);
    }
    if (actor.roles.includes(RoleCode.PlatformAdmin)) return true;
    return (
      role.permissions.every((permission) =>
        actor.permissions.includes(permission),
      ) &&
      (role.documentScopes ?? []).every(
        (scope) =>
          scope !== DocumentScope.Platform &&
          (actor.documentScopes ?? []).includes(scope),
      )
    );
  }

  /**
   * Droits dans UNE école : un rôle obtenu dans une école ne donne rien dans une autre.
   * Seul le rôle d'administrateur plateforme vaut partout.
   */
  async getUserAccess(
    user: Pick<User, 'id' | 'schoolId'>,
    options: AccessOptions = {},
  ): Promise<UserAccess> {
    const rows = await this.assignments.find({
      where: { userId: user.id },
      relations: { role: true },
    });
    const inSchool = (schoolId: string | null) =>
      rows.filter(
        (row) =>
          row.role.code === RoleCode.PlatformAdmin ||
          row.schoolId === schoolId ||
          (row.schoolId === null && schoolId === user.schoolId),
      );
    const isAdmin = (assignments: RoleAssignment[]) =>
      assignments.some(({ role }) => ADMIN_ROLE_CODES.includes(role.code));

    const schoolIds = [...new Set(rows.flatMap((row) => row.schoolId ?? []))];
    let schoolId =
      options.activeSchoolId && schoolIds.includes(options.activeSchoolId)
        ? options.activeSchoolId
        : user.schoolId;
    if (options.preferAdmin && !isAdmin(inSchool(schoolId))) {
      schoolId = schoolIds.find((id) => isAdmin(inSchool(id))) ?? schoolId;
    }

    const current = inSchool(schoolId);
    return {
      roles: [...new Set(current.map((row) => row.role.code))],
      permissions: [...new Set(current.flatMap((row) => row.role.permissions))],
      documentScopes: [
        ...new Set(current.flatMap((row) => row.role.documentScopes ?? [])),
      ],
      isAdmin: isAdmin(current),
      schoolId,
    };
  }

  /** Écoles actives où la personne a un rôle. Sur le portail, seulement celles qu'elle administre. */
  async listUserSchools(
    userId: string,
    adminOnly: boolean,
  ): Promise<{ id: string; name: string; roles: string[] }[]> {
    const rows = await this.assignments.find({
      where: { userId, school: { isActive: true } },
      relations: { role: true, school: true },
    });
    const schools = new Map<string, { id: string; name: string; roles: string[] }>();
    for (const { role, school } of rows) {
      if (!school || (adminOnly && !ADMIN_ROLE_CODES.includes(role.code))) continue;
      const entry = schools.get(school.id) ?? { id: school.id, name: school.name, roles: [] };
      entry.roles.push(role.name);
      schools.set(school.id, entry);
    }
    return [...schools.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }
}
