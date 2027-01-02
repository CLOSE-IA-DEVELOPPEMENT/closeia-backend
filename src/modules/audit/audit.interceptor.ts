import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { InfectedFileException } from '../../antivirus/antivirus.service';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { type AuditedRoute, findAuditedRoute } from './audit.catalog';
import { type AuditEntry, AuditService } from './audit.service';

type AuditedRequest = Request & { user?: AuthenticatedUser };

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown, max: number): string | null =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const http = context.switchToHttp();
    const req = http.getRequest<AuditedRequest>();
    const routePath: unknown = req.route?.path;
    const route =
      typeof routePath === 'string' ? findAuditedRoute(req.method, routePath) : undefined;
    if (!route) return next.handle();

    return next.handle().pipe(
      tap({
        next: (result: unknown) => {
          const status = http.getResponse<Response>().statusCode;
          void this.audit.record(this.buildEntry(req, route, status, result));
        },
        error: (error: unknown) => {
          // InfectedFileInterceptor écrit une trace plus précise.
          if (error instanceof InfectedFileException) return;
          const status =
            error instanceof HttpException
              ? error.getStatus()
              : HttpStatus.INTERNAL_SERVER_ERROR;
          void this.audit.record(this.buildEntry(req, route, status));
        },
      }),
    );
  }

  private buildEntry(
    req: AuditedRequest,
    route: AuditedRoute,
    statusCode: number,
    rawResult?: unknown,
  ): AuditEntry {
    const body = asRecord(req.body);
    const result = asRecord(rawResult);
    const isLogin = route.action === 'auth.login';
    // Une connexion n'a pas encore d'utilisateur : il se trouve dans la réponse,
    // ou, si elle est refusée, dans l'adresse saisie.
    const loggedIn = isLogin ? asRecord(result.user) : {};

    return {
      actorId: req.user?.id ?? text(loggedIn.id, 36),
      actorEmail:
        req.user?.email ??
        text(loggedIn.email, 254) ??
        (isLogin ? (text(body.email, 254)?.toLowerCase() ?? null) : null),
      schoolId: req.user?.schoolId ?? text(loggedIn.schoolId, 36),
      action: route.action,
      resourceType: route.resourceType,
      resourceId: isLogin
        ? null
        : text(req.params[route.idParam ?? 'id'], 64) ?? text(result.id, 64),
      resourceLabel: isLogin
        ? null
        : text(result.nom, 200) ??
          text(result.name, 200) ??
          text(result.title, 200) ??
          text(result.email, 200),
      outcome: statusCode < 400 ? 'SUCCESS' : 'FAILURE',
      statusCode,
      // Les valeurs peuvent contenir des secrets ou des données personnelles.
      fields: isLogin
        ? []
        : Object.keys(body)
            .slice(0, 30)
            .map((key) => key.slice(0, 60)),
      ip: text(req.ip, 45),
      userAgent: text(req.headers['user-agent'], 255),
    };
  }
}
