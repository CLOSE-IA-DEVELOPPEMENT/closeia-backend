import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import type { Observable } from 'rxjs';
import { AntivirusService } from './antivirus.service';

/**
 * Analyse le fichier reçu avant le contrôleur.
 * À placer après FileInterceptor : « @UseInterceptors(FileInterceptor('file'), AntivirusInterceptor) ».
 */
@Injectable()
export class AntivirusInterceptor implements NestInterceptor {
  constructor(private readonly antivirus: AntivirusService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const { file } = context.switchToHttp().getRequest<Request>();
    if (file?.buffer) await this.antivirus.assertClean(file.buffer);
    return next.handle();
  }
}
