import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { User } from '../users/entities/user.entity';
import type { QueryAuditDto } from './dto/query-audit.dto';
import { AuditLog, type AuditOutcome } from './entities/audit-log.entity';

export type AuditEntry = Omit<AuditLog, 'id' | 'createdAt'>;

interface AuditRow {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  resourceLabel: string | null;
  outcome: AuditOutcome;
  statusCode: number;
  fields: string[];
  ip: string | null;
  userAgent: string | null;
  createdAt: Date;
  actorId: string | null;
  actorEmail: string | null;
  firstName: string | null;
  lastName: string | null;
  schoolId: string | null;
  schoolName: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** N'échoue jamais : une panne du journal ne doit pas bloquer l'action de l'utilisateur. */
  async record(entry: AuditEntry): Promise<void> {
    try {
      const complete = { ...entry };
      if (!complete.actorId && complete.actorEmail) {
        // Connexion refusée : rattache la tentative au compte visé, s'il existe.
        const user = await this.users.findOne({
          select: { id: true, schoolId: true },
          where: { email: complete.actorEmail },
        });
        complete.actorId = user?.id ?? null;
        complete.schoolId = user?.schoolId ?? null;
      }
      await this.logs.insert(complete);
    } catch (error) {
      this.logger.error(
        `Écriture du journal impossible (${entry.action})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async findAll(actor: AuthenticatedUser, options: QueryAuditDto) {
    const { page, limit } = options;
    const from = options.from ? new Date(options.from) : undefined;
    const to = options.to ? new Date(options.to) : undefined;
    if (from && to && from >= to) {
      throw new BadRequestException('La période de dates est invalide.');
    }

    const query = this.logs
      .createQueryBuilder('log')
      .leftJoin(User, 'user', 'user.id = log.actorId')
      .leftJoin(School, 'school', 'school.id = log.schoolId')
      .where('1 = 1');

    if (actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (options.schoolId) {
        query.andWhere('log.schoolId = :schoolId', { schoolId: options.schoolId });
      }
    } else if (actor.schoolId) {
      query.andWhere('log.schoolId = :schoolId', { schoolId: actor.schoolId });
    } else {
      query.andWhere('1 = 0');
    }

    if (options.action) query.andWhere('log.action = :action', { action: options.action });
    if (options.outcome) query.andWhere('log.outcome = :outcome', { outcome: options.outcome });
    if (from) query.andWhere('log.createdAt >= :from', { from });
    if (to) query.andWhere('log.createdAt < :to', { to });
    const search = options.search?.trim();
    if (search) {
      query.andWhere(
        new Brackets((filters) => {
          filters
            .where('log.actorEmail ILIKE :search', {
              search: `%${search.replace(/[\\%_]/g, '\\$&')}%`,
            })
            .orWhere('log.resourceLabel ILIKE :search')
            .orWhere('log.resourceId ILIKE :search')
            .orWhere('log.ip ILIKE :search')
            .orWhere(`CONCAT("user"."firstName", ' ', "user"."lastName") ILIKE :search`);
        }),
      );
    }

    const total = await query.clone().getCount();
    const rows = await query
      .select('log.id', 'id')
      .addSelect('log.action', 'action')
      .addSelect('log.resourceType', 'resourceType')
      .addSelect('log.resourceId', 'resourceId')
      .addSelect('log.resourceLabel', 'resourceLabel')
      .addSelect('log.outcome', 'outcome')
      .addSelect('log.statusCode', 'statusCode')
      .addSelect('log.fields', 'fields')
      .addSelect('log.ip', 'ip')
      .addSelect('log.userAgent', 'userAgent')
      .addSelect('log.createdAt', 'createdAt')
      .addSelect('log.actorId', 'actorId')
      .addSelect('log.actorEmail', 'actorEmail')
      .addSelect('user.firstName', 'firstName')
      .addSelect('user.lastName', 'lastName')
      .addSelect('log.schoolId', 'schoolId')
      .addSelect('school.name', 'schoolName')
      .orderBy('log.createdAt', 'DESC')
      .addOrderBy('log.id', 'DESC')
      // limit/offset et non take/skip, ignorés par getRawMany dès qu'il y a une jointure.
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<AuditRow>();

    return {
      items: rows.map(
        ({ actorId, actorEmail, firstName, lastName, schoolId, schoolName, ...log }) => ({
          ...log,
          actor:
            actorId || actorEmail
              ? {
                  id: actorId,
                  email: actorEmail,
                  fullName: `${firstName ?? ''} ${lastName ?? ''}`.trim() || null,
                }
              : null,
          school: schoolId ? { id: schoolId, name: schoolName } : null,
        }),
      ),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }
}
