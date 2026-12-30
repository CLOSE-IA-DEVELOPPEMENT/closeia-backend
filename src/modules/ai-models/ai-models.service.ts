import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ConversationMessage } from '../conversations/entities/conversation-message.entity';
import { RoleCode } from '../roles/roles.constants';
import { AI_MODELS, CHANGE_CRITERION, DEFAULT_AI_MODEL } from './ai-models.catalog';
import { AiModelSetting } from './entities/ai-model-setting.entity';

@Injectable()
export class AiModelsService {
  private readonly logger = new Logger(AiModelsService.name);

  constructor(
    @InjectRepository(AiModelSetting)
    private readonly settings: Repository<AiModelSetting>,
    @InjectRepository(ConversationMessage)
    private readonly messages: Repository<ConversationMessage>,
  ) {}

  /** Modèle à demander au RAG ; undefined = modèle par défaut du serveur. Ne bloque jamais le chat. */
  async modelForChat(): Promise<string | undefined> {
    try {
      const { modelId } = await this.current();
      return modelId === DEFAULT_AI_MODEL ? undefined : modelId;
    } catch (error) {
      this.logger.error(
        'Lecture du modèle choisi impossible : modèle par défaut utilisé.',
        error instanceof Error ? error.stack : String(error),
      );
      return undefined;
    }
  }

  async overview(actor: AuthenticatedUser) {
    this.assertPlatformAdmin(actor);
    const [{ modelId, changedAt }, stats] = await Promise.all([
      this.current(),
      this.stats(),
    ]);
    const models = AI_MODELS.map((model) => {
      const { answers, errors } = stats.get(model.id) ?? { answers: 0, errors: 0 };
      return { ...model, answers, errors, errorRate: answers ? errors / answers : 0 };
    });
    const inUse = models.find((model) => model.id === modelId);
    return {
      currentId: modelId,
      defaultId: DEFAULT_AI_MODEL,
      changedAt,
      criterion: CHANGE_CRITERION,
      changeRecommended:
        !!inUse &&
        inUse.answers >= CHANGE_CRITERION.minAnswers &&
        inUse.errors >= CHANGE_CRITERION.minErrors &&
        inUse.errorRate > CHANGE_CRITERION.minRate,
      models,
    };
  }

  /** Changement permis si le critère est atteint. Le retour au modèle par défaut l'est toujours. */
  async change(modelId: string, actor: AuthenticatedUser) {
    const { currentId, changeRecommended } = await this.overview(actor);
    if (
      modelId !== currentId &&
      modelId !== DEFAULT_AI_MODEL &&
      !changeRecommended
    ) {
      throw new ConflictException(
        'Le critère de changement n’est pas atteint pour le modèle actuel.',
      );
    }
    if (modelId !== currentId) {
      await this.settings.save({
        id: 1,
        modelId,
        changedBy: actor.id,
        changedAt: new Date(),
      });
    }
    // « id » et « name » alimentent le journal d'audit.
    return {
      id: modelId,
      name: AI_MODELS.find((model) => model.id === modelId)?.name ?? modelId,
    };
  }

  private async current(): Promise<{ modelId: string; changedAt: Date | null }> {
    const setting = await this.settings.findOneBy({ id: 1 });
    // Un modèle retiré du catalogue ne doit plus être utilisé.
    return setting && AI_MODELS.some((model) => model.id === setting.modelId)
      ? { modelId: setting.modelId, changedAt: setting.changedAt }
      : { modelId: DEFAULT_AI_MODEL, changedAt: null };
  }

  private async stats(): Promise<Map<string, { answers: number; errors: number }>> {
    const since = new Date(Date.now() - CHANGE_CRITERION.days * 86_400_000);
    const rows = await this.messages
      .createQueryBuilder('message')
      .select('message.modelName', 'model')
      .addSelect('COUNT(*)', 'answers')
      .addSelect(`COUNT(*) FILTER (WHERE message.reportCause = 'model')`, 'errors')
      .where('message.role = :role', { role: 'assistant' })
      .andWhere('message.status = :status', { status: 'done' })
      .andWhere('message.modelName IS NOT NULL')
      .andWhere('message.createdAt >= :since', { since })
      .groupBy('message.modelName')
      .getRawMany<{ model: string; answers: string; errors: string }>();
    return new Map(
      rows.map((row) => [
        row.model,
        { answers: Number(row.answers), errors: Number(row.errors) },
      ]),
    );
  }

  private assertPlatformAdmin(actor: AuthenticatedUser): void {
    if (!actor.roles.includes(RoleCode.PlatformAdmin)) {
      throw new ForbiddenException(
        'Seul un administrateur plateforme peut gérer le modèle d’IA.',
      );
    }
  }
}
