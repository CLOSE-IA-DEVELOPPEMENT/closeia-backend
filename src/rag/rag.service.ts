import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Résultat de l'analyse d'une photo (réalité augmentée).
export type ScanHighlight = {
  kind: 'date' | 'time' | 'contact';
  text: string;
  box: { x: number; y: number; w: number; h: number };
};
export type ScanAnalysis = {
  text: string;
  summary: string;
  keyPoints: string[];
  dates: string[];
  answer: string | null;
  image: { width: number; height: number };
  highlights: ScanHighlight[];
  model: string;
};

/** Page d'un document (image PNG) avec le passage cité entouré. */
export type LocatedPassage = {
  image: Buffer;
  // Nombre de zones entourées : 0 = passage non retrouvé dans la page.
  count: number;
  page: number;
  pageCount: number;
  // Hauteur (0 à 1) du premier passage entouré.
  focusY: number;
};

export type RagChatEvent =
  | { type: 'text'; delta: string }
  | { type: 'references'; references: unknown[] }
  | { type: 'insufficient' }
  | {
      type: 'done';
      provider?: string;
      model?: string;
      // Identifiants des deux messages enregistrés (question, réponse) : ajoutés par ConversationsService.
      messageId?: string;
      userMessageId?: string;
      // Consommation annoncée par le fournisseur, réservée aux statistiques.
      inputTokens?: number;
      outputTokens?: number;
    }
  | { type: 'error'; code?: string; message: string };

export type RagIngestResult = { indexed: true } | { indexed: false; reason: string };

/** Raison lisible par un administrateur ; le détail technique reste dans les journaux. */
function ingestFailureReason(status: number): string {
  if (status === 422) {
    return 'Aucun texte lisible n’a été trouvé dans ce document. Vérifiez qu’il n’est ni vide, ni protégé, ni trop flou.';
  }
  if (status === 413 || status === 415) {
    return 'Le format ou la taille de ce fichier n’est pas accepté.';
  }
  return INGEST_UNAVAILABLE;
}

const INGEST_UNAVAILABLE =
  'Le service d’indexation n’a pas répondu. Réessayez dans quelques minutes.';

const tokenCount = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly ragUrl: string;
  private readonly ragApiKey?: string;

  constructor(config: ConfigService) {
    this.ragUrl = config
      .get<string>('RAG_URL', 'http://localhost:8000')
      .replace(/\/+$/, '');
    this.ragApiKey = config.get<string>('RAG_API_KEY') || undefined;
  }

  async *streamChat(params: {
    question: string;
    spaceIds: string[];
    sourceIds: string[];
    conversationId: string;
    history: { role: 'user' | 'assistant'; content: string }[];
    // Langue imposée pour la réponse (ex. « fr » et « French »). Absente : langue de la question.
    language?: { code: string; name: string };
    // Modèle choisi par l'administrateur. Absent : modèle par défaut du RAG.
    model?: string;
    signal: AbortSignal;
  }): AsyncGenerator<RagChatEvent> {
    const headers: Record<string, string> = {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
    };
    if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;

    let response: Response;
    try {
      response = await fetch(`${this.ragUrl}/v1/rag/chat/stream`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: params.question,
          space_ids: params.spaceIds,
          source_ids: params.sourceIds,
          conversation_id: params.conversationId,
          history: params.history,
          ...(params.model ? { model: params.model } : {}),
          ...(params.language
            ? {
                language: params.language.code,
                language_name: params.language.name,
              }
            : {}),
        }),
        signal: AbortSignal.any([params.signal, AbortSignal.timeout(120_000)]),
      });
    } catch (error) {
      if (params.signal.aborted) throw error;
      this.logger.error(
        `Connexion au flux RAG impossible: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Le service de génération est indisponible.',
      );
    }

    if (!response.ok) {
      const detail = await response.text();
      this.logger.warn(`Flux RAG refusé (${response.status}): ${detail}`);
      throw new ServiceUnavailableException(
        'Le service de génération est indisponible.',
      );
    }
    if (!response.body) {
      throw new ServiceUnavailableException(
        'Le service de génération ne renvoie aucun flux.',
      );
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let eventName = '';
    let dataLines: string[] = [];
    const dispatch = (): RagChatEvent | null => {
      const name = eventName;
      const data = dataLines.join('\n');
      eventName = '';
      dataLines = [];
      if (!name) return null;
      let payload: unknown;
      try {
        payload = data ? JSON.parse(data) : {};
      } catch {
        return null;
      }
      if (name === 'text' && isRecord(payload)) {
        const delta = payload.delta ?? payload.text;
        return typeof delta === 'string' ? { type: 'text', delta } : null;
      }
      if (name === 'references' && Array.isArray(payload)) {
        return {
          type: 'references',
          references: payload,
        };
      }
      if (name === 'insufficient') return { type: 'insufficient' };
      if (name === 'done' && isRecord(payload)) {
        return {
          type: 'done',
          provider:
            typeof payload.provider === 'string' ? payload.provider : undefined,
          model: typeof payload.model === 'string' ? payload.model : undefined,
          inputTokens: tokenCount(payload.input_tokens),
          outputTokens: tokenCount(payload.output_tokens),
        };
      }
      if (name === 'error' && isRecord(payload)) {
        return {
          type: 'error',
          code: typeof payload.code === 'string' ? payload.code : undefined,
          message:
            typeof payload.message === 'string'
              ? payload.message
              : 'Échec du RAG.',
        };
      }
      return null;
    };
    const processLine = (line: string): RagChatEvent | null => {
      if (line === '') return dispatch();
      if (line.startsWith(':')) return null;
      const separator = line.indexOf(':');
      const field = separator < 0 ? line : line.slice(0, separator);
      let value = separator < 0 ? '' : line.slice(separator + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') eventName = value;
      if (field === 'data') dataLines.push(value);
      return null;
    };

    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r\n|\n|\r/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const event = processLine(line);
          if (event) yield event;
        }
      }
      buffer += decoder.decode();
      if (buffer) processLine(buffer);
      const finalEvent = dispatch();
      if (finalEvent) yield finalEvent;
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }

  // Recherche de passages (sans génération de réponse). Les identifiants d'espaces et de sources
  // sont ceux que l'utilisateur a le droit de lire : le RAG ne cherche que dedans.
  async search(params: {
    query: string;
    spaceIds: string[];
    sourceIds: string[];
    limit: number;
  }): Promise<
    {
      chunk_id: number;
      source_id: string;
      space_id: string;
      version: number;
      title: string | null;
      page: number | null;
      text: string;
      score: number;
    }[]
  > {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;
    let response: Response;
    try {
      response = await fetch(`${this.ragUrl}/v1/rag/search`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: params.query,
          space_ids: params.spaceIds,
          source_ids: params.sourceIds,
          limit: params.limit,
        }),
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      this.logger.warn(
        `Recherche RAG impossible: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Le service de recherche est indisponible.');
    }
    if (!response.ok) {
      this.logger.warn(`Recherche RAG refusée (${response.status}).`);
      throw new ServiceUnavailableException('Le service de recherche est indisponible.');
    }
    const data: unknown = await response.json();
    return Array.isArray(data) ? (data as Awaited<ReturnType<RagService['search']>>) : [];
  }

  // Lit une photo (OCR), la résume et repère dates, heures et contacts avec leur position.
  async analyzeScan(
    file: Express.Multer.File,
    options: { question?: string; language?: string },
  ): Promise<ScanAnalysis> {
    const body = new FormData();
    body.append('language', options.language === 'en' ? 'en' : 'fr');
    if (options.question?.trim()) body.append('question', options.question.trim());
    body.append('image', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), file.originalname || 'scan.jpg');

    const headers: Record<string, string> = {};
    if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;
    let response: Response;
    try {
      response = await fetch(`${this.ragUrl}/v1/rag/ar/analyze`, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      this.logger.warn(`Analyse RAG indisponible: ${error instanceof Error ? error.message : String(error)}`);
      throw new ServiceUnavailableException("Le service d'analyse est indisponible.");
    }
    if (!response.ok) {
      this.logger.warn(`Analyse RAG refusée (${response.status}): ${await response.text()}`);
      throw new ServiceUnavailableException("L'analyse de la photo a échoué.");
    }
    return (await response.json()) as ScanAnalysis;
  }

  /** Dessine la page demandée et y entoure le passage cité. */
  async locate(params: {
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'originalname'>;
    page: number;
    excerpt: string;
  }): Promise<LocatedPassage> {
    const body = new FormData();
    body.append('page', String(params.page));
    body.append('excerpt', params.excerpt);
    body.append(
      'file',
      new Blob([new Uint8Array(params.file.buffer)], { type: params.file.mimetype }),
      params.file.originalname,
    );

    const headers: Record<string, string> = {};
    if (this.ragApiKey) headers['X-RAG-API-Key'] = this.ragApiKey;
    let response: Response;
    let image: Buffer;
    try {
      response = await fetch(`${this.ragUrl}/v1/rag/locate`, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(40_000),
      });
      image = Buffer.from(await response.arrayBuffer());
    } catch (error) {
      this.logger.warn(
        `Repérage RAG indisponible: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException('Le repérage du passage est indisponible.');
    }
    if (!response.ok) {
      this.logger.warn(`Repérage RAG refusé (${response.status}): ${image.toString('utf8', 0, 300)}`);
      if (response.status === 415 || response.status === 422) {
        throw new UnprocessableEntityException('Le passage ne peut pas être repéré dans ce document.');
      }
      throw new ServiceUnavailableException('Le repérage du passage est indisponible.');
    }
    const header = (name: string, fallback: number): number => {
      const value = Number(response.headers.get(name) ?? fallback);
      return Number.isFinite(value) ? value : fallback;
    };
    return {
      image,
      count: header('x-highlight-count', 0),
      page: header('x-page', params.page),
      pageCount: header('x-page-count', 1),
      focusY: header('x-highlight-y', 0),
    };
  }

  async ingest(params: {
    spaceId: string;
    sourceId: string;
    version: number;
    title?: string;
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'originalname'>;
  }): Promise<RagIngestResult> {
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
        this.logger.warn(
          `Ingestion RAG échouée (${response.status}): ${detail}`,
        );
        return { indexed: false, reason: ingestFailureReason(response.status) };
      }

      this.logger.log(
        `Source ${params.sourceId} indexée dans l’espace ${params.spaceId} par le RAG.`,
      );
      return { indexed: true };
    } catch (error) {
      this.logger.warn(
        `Service RAG indisponible: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { indexed: false, reason: INGEST_UNAVAILABLE };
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
