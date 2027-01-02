import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { isUUID } from 'class-validator';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { DataSource } from 'typeorm';
import { InfectedFileException } from '../../antivirus/antivirus.service';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentGroup } from '../groups/entities/document-group.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { DocumentSpace } from '../spaces/entities/document-space.entity';
import { User } from '../users/entities/user.entity';
import { INFECTED_FILE_ACTION } from './audit.catalog';
import { AuditService } from './audit.service';

type UploadRequest = Request & { user?: AuthenticatedUser };

/** Où le fichier devait aller, et l'établissement à prévenir. */
interface UploadTarget {
  place: string;
  schoolId: string | null;
}

/** Multer lit les noms en latin1 alors que les navigateurs les envoient en UTF-8. */
function fileName(raw: string | undefined): string {
  if (!raw) return 'fichier sans nom';
  const decoded = Buffer.from(raw, 'latin1').toString('utf8');
  const isMisread = [...raw].every((char) => char <= '\u00ff') && !decoded.includes('\ufffd');
  return (isMisread ? decoded : raw).slice(0, 150);
}

/** Virus refusé : trace dans le journal d'audit et alerte rouge pour les administrateurs. */
@Injectable()
export class InfectedFileInterceptor implements NestInterceptor {
  private readonly logger = new Logger(InfectedFileInterceptor.name);

  constructor(
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly dataSource: DataSource,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    return next.handle().pipe(
      tap({
        error: (error: unknown) => {
          if (!(error instanceof InfectedFileException)) return;
          const req = context.switchToHttp().getRequest<UploadRequest>();
          void this.report(req).catch((reason: unknown) =>
            this.logger.error(
              'Alerte de virus non envoyée',
              reason instanceof Error ? reason.stack : String(reason),
            ),
          );
        },
      }),
    );
  }

  private async report(req: UploadRequest): Promise<void> {
    const actor = req.user;
    const name = fileName(req.file?.originalname);
    const { place, schoolId } = await this.findTarget(req);

    await this.audit.record({
      actorId: actor?.id ?? null,
      actorEmail: actor?.email ?? null,
      schoolId,
      action: INFECTED_FILE_ACTION,
      resourceType: 'file',
      resourceId: null,
      resourceLabel: name,
      outcome: 'FAILURE',
      statusCode: 400,
      fields: [],
      ip: req.ip?.slice(0, 45) ?? null,
      userAgent: req.headers['user-agent']?.slice(0, 255) ?? null,
    });

    const user = actor && (await this.dataSource.getRepository(User).findOneBy({ id: actor.id }));
    const author =
      `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || actor?.email || 'un inconnu';
    await this.notifications.notifyAdmins(schoolId, {
      kind: 'danger',
      title: `Virus bloqué : ${name}`,
      message: `Importé par ${author}, ${place}. Le fichier n’a pas été enregistré.`,
      link: '/audit',
    });
  }

  private async findTarget({ params, path, user, body }: UploadRequest): Promise<UploadTarget> {
    const ownSchoolId = user?.schoolId ?? null;
    if (params.spaceId) {
      const space = await this.dataSource
        .getRepository(DocumentSpace)
        .findOneBy({ id: String(params.spaceId) });
      if (space) return { place: `dans l’espace ${space.name}`, schoolId: space.schoolId };
    }
    const id = String(params.id ?? '');
    if (path.includes('/groups/')) {
      const group = await this.dataSource.getRepository(DocumentGroup).findOneBy({ id });
      if (group) return { place: `dans le groupe ${group.name}`, schoolId: group.schoolId };
    }
    if (path.includes('/etablissements/')) {
      const school = await this.dataSource.getRepository(School).findOneBy({ id });
      if (school) return { place: `comme logo de ${school.name}`, schoolId: school.id };
    }
    if (path.endsWith('/profile/photo')) {
      return { place: 'comme photo de profil', schoolId: ownSchoolId };
    }
    if (path.endsWith('/users/import')) {
      // L'administrateur plateforme choisit l'établissement dans le formulaire.
      const chosen = (body as { schoolId?: unknown } | undefined)?.schoolId;
      const canChoose = user?.roles.includes(RoleCode.PlatformAdmin);
      return {
        place: 'dans l’import d’utilisateurs',
        schoolId:
          canChoose && typeof chosen === 'string' && isUUID(chosen) ? chosen : ownSchoolId,
      };
    }
    return { place: 'dans l’assistance AR', schoolId: ownSchoolId };
  }
}
