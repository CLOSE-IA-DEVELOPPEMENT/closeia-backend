import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ExcelJS from 'exceljs';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, IsNull, MoreThan, Not, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { User } from '../users/entities/user.entity';
import { AUDIT_ACTION_LABELS } from './audit-labels';
import { signAuditLog } from './audit-signature';
import type { QueryAuditDto } from './dto/query-audit.dto';
import { AuditLog, type AuditOutcome } from './entities/audit-log.entity';

export type AuditEntry = Omit<
  AuditLog,
  'id' | 'createdAt' | 'sequence' | 'previousHash' | 'hash'
>;

export interface AuditIntegrity {
  /** DISABLED : AUDIT_SECRET n'est pas configurée sur le serveur. */
  status: 'INTACT' | 'ALTERED' | 'DISABLED';
  /** Traces signées vérifiées avec succès. */
  checked: number;
  /** Traces enregistrées sans signature. */
  unsigned: number;
  /** Première trace suspecte. */
  brokenAt: { id: string; createdAt: Date } | null;
}

const VERIFY_BATCH = 1000;
const MAX_EXPORT_ROWS = 5000;

/** Excel ne connaît pas les fuseaux : on écrit l'heure du Cameroun (UTC+1 toute l'année). */
const toCameroonTime = (date: Date): Date => new Date(date.getTime() + 3_600_000);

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
  private readonly secret?: string;

  constructor(
    @InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>,
    @InjectRepository(User) private readonly users: Repository<User>,
    config: ConfigService,
  ) {
    this.secret = config.get<string>('AUDIT_SECRET');
    if (!this.secret) {
      this.logger.warn("AUDIT_SECRET absente : le journal d'audit n'est pas signé.");
    }
  }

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
      if (this.secret) await this.insertSigned(complete, this.secret);
      else await this.logs.insert(complete);
    } catch (error) {
      this.logger.error(
        `Écriture du journal impossible (${entry.action})`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Relit toute la chaîne de signatures. Elle mélange les établissements,
   * d'où l'accès réservé à l'administrateur plateforme.
   */
  async verifyIntegrity(actor: AuthenticatedUser): Promise<AuditIntegrity> {
    if (!actor.roles.includes(RoleCode.PlatformAdmin)) {
      throw new ForbiddenException(
        'Seul un administrateur plateforme peut vérifier le journal.',
      );
    }
    const unsigned = await this.logs.count({ where: { sequence: IsNull() } });
    if (!this.secret) return { status: 'DISABLED', checked: 0, unsigned, brokenAt: null };

    let checked = 0;
    let previousHash: string | null = null;
    for (;;) {
      const batch: AuditLog[] = await this.logs.find({
        where: { sequence: MoreThan(checked) },
        order: { sequence: 'ASC' },
        take: VERIFY_BATCH,
      });
      for (const log of batch) {
        if (
          log.sequence !== checked + 1 ||
          log.previousHash !== previousHash ||
          log.hash !== signAuditLog(log, this.secret)
        ) {
          return {
            status: 'ALTERED',
            checked,
            unsigned,
            brokenAt: { id: log.id, createdAt: log.createdAt },
          };
        }
        checked += 1;
        previousHash = log.hash;
      }
      if (batch.length < VERIFY_BATCH) {
        return { status: 'INTACT', checked, unsigned, brokenAt: null };
      }
    }
  }

  private async insertSigned(entry: AuditEntry, secret: string): Promise<void> {
    await this.logs.manager.transaction(async (manager) => {
      // Une écriture à la fois : deux traces ne doivent pas suivre la même.
      await manager.query(`SELECT pg_advisory_xact_lock(hashtext('audit_logs'))`);
      const last = await manager.findOne(AuditLog, {
        where: { sequence: Not(IsNull()) },
        order: { sequence: 'DESC' },
      });
      const log = {
        ...entry,
        id: randomUUID(),
        createdAt: new Date(),
        sequence: (last?.sequence ?? 0) + 1,
        previousHash: last?.hash ?? null,
      };
      await manager.insert(AuditLog, { ...log, hash: signAuditLog(log, secret) });
    });
  }

  /** Fichier Excel des traces visibles à l'écran, avec les mêmes filtres et le même périmètre. */
  async exportExcel(actor: AuthenticatedUser, options: QueryAuditDto): Promise<Buffer> {
    const { items, meta } = await this.findAll(actor, {
      ...options,
      page: 1,
      limit: MAX_EXPORT_ROWS,
    });
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CloseIA';
    const sheet = workbook.addWorksheet('Journal d’audit');
    sheet.columns = [
      { header: 'Date', key: 'date', width: 20, style: { numFmt: 'dd/mm/yyyy hh:mm:ss' } },
      { header: 'Action', key: 'action', width: 38 },
      { header: 'Résultat', key: 'outcome', width: 12 },
      { header: 'Auteur', key: 'actor', width: 28 },
      { header: 'E-mail', key: 'email', width: 34 },
      { header: 'Ressource', key: 'resource', width: 36 },
      { header: 'Établissement', key: 'school', width: 30 },
      { header: 'Adresse IP', key: 'ip', width: 18 },
    ];
    sheet.addRows(
      items.map((log) => ({
        date: toCameroonTime(new Date(log.createdAt)),
        action: AUDIT_ACTION_LABELS[log.action] ?? log.action,
        outcome: log.outcome === 'SUCCESS' ? 'Réussie' : 'Échouée',
        actor: log.actor?.fullName ?? 'Non identifié',
        email: log.actor?.email ?? '',
        resource: log.resourceLabel ?? log.resourceId ?? '',
        school: log.school?.name ?? '',
        ip: log.ip ?? '',
      })),
    );
    if (meta.total > items.length) {
      sheet.addRow({
        action: `Fichier limité aux ${items.length} traces les plus récentes sur ${meta.total}. Réduisez la période pour avoir les autres.`,
      });
    }
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = 'A1:H1';
    return Buffer.from(await workbook.xlsx.writeBuffer());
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
