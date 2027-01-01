import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RagService } from '../../rag/rag.service';
import { AiModelsService } from '../ai-models/ai-models.service';
import { CHAT_LANGUAGE_NAMES, insufficientAnswer } from '../conversations/chat-languages';
import { type DocumentSource, SourceStatus } from '../spaces/entities/document-source.entity';
import type { AssistEquipmentDto } from './dto/assist-equipment.dto';
import { EquipmentsService } from './equipments.service';

/** Même forme que les références du chat : « Voir la preuve » ouvre le même écran. */
export interface AssistReference {
  id: string;
  marker: number;
  documentId: string;
  spaceId: string;
  documentName: string;
  version: string;
  kind: 'image' | 'pdf';
  page: number | null;
  excerpt: string;
}

export interface AssistAnswer {
  status: 'done' | 'insufficient';
  answer: string;
  references: AssistReference[];
}

@Injectable()
export class EquipmentAssistService {
  constructor(
    private readonly equipments: EquipmentsService,
    private readonly rag: RagService,
    private readonly aiModels: AiModelsService,
  ) {}

  /** Répond à partir des seuls documents de l'équipement que l'utilisateur peut lire. */
  async assist(
    id: string,
    dto: AssistEquipmentDto,
    actor: AuthenticatedUser,
    signal: AbortSignal,
  ): Promise<AssistAnswer> {
    const { equipment, sources } = await this.equipments.findReadable(id, actor);
    const question = dto.question?.trim();
    const step = equipment.steps.find((item) => item.id === dto.stepId);
    if (dto.stepId && !step) throw new NotFoundException('Étape introuvable.');
    if (!step && !question) {
      throw new BadRequestException('Choisissez une étape ou posez une question.');
    }

    const insufficient: AssistAnswer = {
      status: 'insufficient',
      answer: insufficientAnswer(dto.language),
      references: [],
    };
    const linked = sources.filter(
      (source) =>
        source.status === SourceStatus.AVAILABLE &&
        equipment.sourceKeys.includes(source.sourceKey),
    );
    // Sans ce test, une liste vide laisserait le RAG chercher dans tout l'espace.
    if (linked.length === 0) return insufficient;

    const model = await this.aiModels.modelForChat();
    let answer = '';
    let references: AssistReference[] = [];
    for await (const event of this.rag.streamChat({
      question: [
        equipment.name,
        step && `${step.title} : ${step.instruction}`,
        question || 'Comment réaliser cette étape correctement et en sécurité ?',
      ]
        .filter(Boolean)
        .join('\n'),
      spaceIds: [equipment.spaceId],
      sourceIds: linked.map((source) => source.sourceKey),
      conversationId: randomUUID(),
      history: [],
      ...(dto.language
        ? { language: { code: dto.language, name: CHAT_LANGUAGE_NAMES[dto.language] } }
        : {}),
      ...(model ? { model } : {}),
      signal,
    })) {
      if (event.type === 'text') answer += event.delta;
      if (event.type === 'references') references = this.toReferences(event.references, linked);
      if (event.type === 'insufficient') return insufficient;
      if (event.type === 'error') throw new ServiceUnavailableException(event.message);
      if (event.type === 'done' && answer.trim()) {
        return { status: 'done', answer: answer.trim(), references };
      }
    }
    throw new ServiceUnavailableException('Le service de génération n’a pas terminé sa réponse.');
  }

  private toReferences(items: unknown[], sources: DocumentSource[]): AssistReference[] {
    return items.flatMap((item, index) => {
      if (typeof item !== 'object' || item === null) return [];
      const citation = item as Record<string, unknown>;
      const source = sources.find(
        ({ sourceKey, version }) =>
          sourceKey === citation.source_id && version === Number(citation.version),
      );
      if (!source || typeof citation.chunk_id !== 'number') return [];
      const page =
        typeof citation.page === 'number' && citation.page >= 1 ? Math.floor(citation.page) : null;
      return [
        {
          id: `${source.sourceKey}~${source.version}~${citation.chunk_id}~${page ?? 0}`,
          marker: index + 1,
          documentId: source.id,
          spaceId: source.spaceId,
          documentName: source.title,
          version: String(source.version),
          kind: source.mimeType.startsWith('image/') ? ('image' as const) : ('pdf' as const),
          page,
          excerpt: typeof citation.excerpt === 'string' ? citation.excerpt : '',
        },
      ];
    });
  }
}
