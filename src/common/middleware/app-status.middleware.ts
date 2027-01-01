import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';

// Compare deux versions « 1.10.0 » / « 1.9.2 » : négatif si a < b, 0 si égales, positif si a > b.
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// Deux interrupteurs lus dans le .env à chaque requête (pas besoin de recompiler) :
//  - MAINTENANCE_MODE=true  -> 503 { code: 'MAINTENANCE' }  (écran « Service momentanément indisponible »)
//  - MIN_APP_VERSION=1.1.0  -> 426 { code: 'APP_UPDATE_REQUIRED', minVersion } pour les versions plus anciennes
// Les routes /api/docs et /api/health restent toujours accessibles.
export function createAppStatusMiddleware(config: ConfigService) {
  return (req: Request, res: Response, next: NextFunction) => {
    const path = req.originalUrl ?? req.url;
    if (path.startsWith('/api/docs') || path.startsWith('/api/health') || req.method === 'OPTIONS') return next();

    if (config.get<string>('MAINTENANCE_MODE') === 'true') {
      res.setHeader('Retry-After', '60');
      return res.status(503).json({ statusCode: 503, code: 'MAINTENANCE', message: 'Service momentanément indisponible' });
    }

    const minVersion = config.get<string>('MIN_APP_VERSION')?.trim();
    const appVersion = req.header('x-app-version');
    // Sans en-tête (portail admin, outils), on ne bloque pas : seule l'application mobile envoie sa version.
    if (minVersion && appVersion && compareVersions(appVersion, minVersion) < 0) {
      res.setHeader('x-min-app-version', minVersion);
      return res.status(426).json({ statusCode: 426, code: 'APP_UPDATE_REQUIRED', minVersion, message: 'Mise à jour nécessaire' });
    }
    next();
  };
}
