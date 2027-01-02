import { connect } from 'node:net';
import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TIMEOUT_MS = 60_000;

/** Fichier infecté : l'erreur est repérée par InfectedFileInterceptor, qui prévient les administrateurs. */
export class InfectedFileException extends BadRequestException {
  constructor() {
    super('Ce fichier contient un virus ou un programme dangereux. Il n’a pas été importé.');
  }
}

/**
 * Analyse les fichiers avec ClamAV (commande INSTREAM du démon clamd).
 * Sans CLAMAV_HOST, l'analyse est désactivée. Avec, un fichier non analysé est refusé.
 */
@Injectable()
export class AntivirusService {
  private readonly logger = new Logger(AntivirusService.name);
  private readonly host?: string;
  private readonly port: number;

  constructor(config: ConfigService) {
    this.host = config.get<string>('CLAMAV_HOST')?.trim() || undefined;
    this.port = Number(config.get<string>('CLAMAV_PORT') || 3310);
    if (!this.host) this.logger.warn('CLAMAV_HOST absent : fichiers importés sans antivirus.');
  }

  async assertClean(content: Buffer): Promise<void> {
    if (!this.host) return;
    let reply: string;
    try {
      reply = await this.scan(this.host, content);
    } catch (error) {
      this.logger.error(
        `Antivirus injoignable : ${error instanceof Error ? error.message : String(error)}`,
      );
      throw this.unavailable();
    }
    if (reply.endsWith(' FOUND')) {
      this.logger.warn(`Fichier refusé par l’antivirus : ${reply}`);
      throw new InfectedFileException();
    }
    if (!reply.endsWith(' OK')) {
      this.logger.error(`Réponse inattendue de l’antivirus : ${reply}`);
      throw this.unavailable();
    }
  }

  private unavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException(
      'L’antivirus est momentanément indisponible. Réessayez dans quelques minutes.',
    );
  }

  private scan(host: string, content: Buffer): Promise<string> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host, port: this.port });
      let reply = '';
      socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('délai dépassé')));
      socket.on('connect', () => {
        const size = Buffer.alloc(4);
        size.writeUInt32BE(content.length);
        socket.write('zINSTREAM\0');
        if (content.length) {
          socket.write(size);
          socket.write(content);
        }
        socket.write(Buffer.alloc(4)); // taille 0 : fin du fichier
      });
      socket.on('data', (chunk) => (reply += chunk.toString('utf8')));
      socket.on('error', reject);
      socket.on('close', () => resolve(reply.replace(/\0/g, '').trim()));
    });
  }
}
