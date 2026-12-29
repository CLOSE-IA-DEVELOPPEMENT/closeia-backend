import { createHmac } from 'node:crypto';
import type { AuditLog } from './entities/audit-log.entity';

export type SignedAuditLog = Omit<AuditLog, 'hash'>;

/** Un emoji coupé en deux est remplacé par PostgreSQL : on signe le texte tel qu'il sera relu. */
const asStored = (value: unknown): unknown =>
  typeof value === 'string' ? Buffer.from(value, 'utf8').toString('utf8') : value;

/**
 * Signature HMAC-SHA256 d'une trace. Elle inclut celle de la trace précédente (previousHash) :
 * modifier ou retirer une ligne casse la chaîne. L'ordre des champs ne doit jamais changer.
 */
export function signAuditLog(log: SignedAuditLog, secret: string): string {
  const content = [
    log.sequence,
    log.previousHash,
    log.id,
    log.createdAt.toISOString(),
    log.actorId,
    log.actorEmail,
    log.schoolId,
    log.action,
    log.resourceType,
    log.resourceId,
    log.resourceLabel,
    log.outcome,
    log.statusCode,
    log.fields,
    log.ip,
    log.userAgent,
  ].map(asStored);
  return createHmac('sha256', secret).update(JSON.stringify(content)).digest('hex');
}
