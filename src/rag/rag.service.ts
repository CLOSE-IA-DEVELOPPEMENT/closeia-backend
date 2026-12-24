import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly ragUrl: string;
  private readonly ragApiKey?: string;

  constructor(config: ConfigService) {
    this.ragUrl = (config.get<string>('RAG_URL', 'http://localhost:8000')).replace(/\/+$/, '');
    this.ragApiKey = config.get<string>('RAG_API_KEY') || undefined;
  }

  async ingest(params: {
    spaceId: string;
    sourceId: string;
    version: number;
    title?: string;
    file: Express.Multer.File;
  }): Promise<boolean> {
    try {
      const body = new FormData();
      body.append('space_id', params.spaceId);
      body.append('source_id', params.sourceId);
      body.append('version', String(params.version));
      if (params.title) body.append('title', params.title);
      const fileBytes = new Uint8Array(params.file.buffer);
      body.append(
        'file',
        new Blob([fileBytes], { type: params.file.mimetype }),
        params.file.originalname,
      );

      const headers: Record<string, string> = {};
      if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;

      const response = await fetch(`${this.ragUrl}/v1/rag/ingest`, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        const detail = await response.text();
        this.logger.warn(`Ingestion RAG échouée (${response.status}): ${detail}`);
        return false;
      }
      this.logger.log(
        `Source ${params.sourceId} indexée dans l’espace ${params.spaceId} par le RAG.`,
      );
      return true;
    } catch (error) {
      this.logger.warn(
        `Service RAG indisponible: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async deactivate(sourceId: string): Promise<boolean> {
    try {
      const headers: Record<string, string> = {};
      if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;
      const response = await fetch(
        `${this.ragUrl}/v1/rag/sources/${encodeURIComponent(sourceId)}`,
        {
          method: 'DELETE',
          headers,
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        this.logger.warn(`Désactivation RAG échouée (${response.status}).`);
      }
      return response.ok;
    } catch (error) {
      this.logger.warn(
        `Désactivation RAG impossible: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
