import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, IsNull, Not, Repository, type SelectQueryBuilder } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AiModelsService } from '../ai-models/ai-models.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RoleCode } from '../roles/roles.constants';
import { User } from '../users/entities/user.entity';
import { RagService, type RagChatEvent } from '../../rag/rag.service';
import { SpacesService } from '../spaces/spaces.service';
import { DocumentSource } from '../spaces/entities/document-source.entity';
import { ConversationMessage } from './entities/conversation-message.entity';
import type {
  ChatReference,
  ConversationMessageStatus,
} from './entities/conversation-message.entity';
import { Conversation } from './entities/conversation.entity';
import {
  CHAT_LANGUAGE_NAMES,
  insufficientAnswer,
  type ChatLanguage,
} from './chat-languages';
import { CreateConversationDto } from './dto/create-conversation.dto';
import type { HandleReportDto } from './dto/handle-report.dto';
import { UpdateConversationDto } from './dto/update-conversation.dto';

/** Motifs du signalement, dans les mots de l'application mobile. */
const REASON_LABELS: Record<string, string> = {
  incorrect: 'réponse incorrecte',
  bad_source: 'mauvaise source',
  incomplete: 'réponse incomplète',
  off_topic: 'hors sujet',
  inappropriate: 'contenu inapproprié',
  other: 'autre motif',
};

type AnswerMetrics = {
  responseMs?: number;
  inputTokens?: number;
  outputTokens?: number;
};

const DEFAULT_TITLE = 'Nouvelle conversation';
const MAX_PAGE_SIZE = 100;
/** Efface le traitement d'un signalement. */
const NOT_HANDLED = {
  reportCause: null,
  reportReply: null,
  reportHandledAt: null,
  reportHandledBy: null,
  reportHiddenAt: null,
} as const;

type PageOptions = { limit?: number; cursor?: string };
type ReportsOptions = {
  page?: number;
  limit?: number;
  search?: string;
  status?: 'pending' | 'handled';
  from?: string;
  to?: string;
  schoolId?: string;
};
type SseEvent = RagChatEvent;
type Cursor = { date: string; id: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function encodeCursor(cursor: Cursor): string {
  return Buffer.from(`${cursor.date}|${cursor.id}`).toString('base64url');
}

function decodeCursor(value?: string): Cursor | null {
  if (!value) return null;
  try {
    const decoded = Buffer.from(value, 'base64url').toString('utf8');
    const separator = decoded.lastIndexOf('|');
    const date = decoded.slice(0, separator);
    const id = decoded.slice(separator + 1);
    if (
      separator < 1 ||
      !Number.isFinite(Date.parse(date)) ||
      !/^[0-9a-f-]{36}$/i.test(id)
    ) {
      throw new Error('invalid cursor');
    }
    return { date, id };
  } catch {
    throw new BadRequestException('Le curseur de pagination est invalide.');
  }
}

function pageSize(value?: number): number {
  if (value === undefined) return 20;
  if (!Number.isInteger(value) || value < 1 || value > MAX_PAGE_SIZE) {
    throw new BadRequestException(
      `La limite doit être comprise entre 1 et ${MAX_PAGE_SIZE}.`,
    );
  }
  return value;
}

@Injectable()
export class ConversationsService {
  private readonly logger = new Logger(ConversationsService.name);

  constructor(
    @InjectRepository(Conversation)
    private readonly conversations: Repository<Conversation>,
    @InjectRepository(ConversationMessage)
    private readonly messages: Repository<ConversationMessage>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly spaces: SpacesService,
    private readonly rag: RagService,
    private readonly aiModels: AiModelsService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(dto: CreateConversationDto, actor: AuthenticatedUser) {
    if (dto.spaceId) await this.spaces.readableChatSources(dto.spaceId, actor);
    const conversation = await this.conversations.save(
      this.conversations.create({
        userId: actor.id,
        spaceId: dto.spaceId ?? null,
        title: DEFAULT_TITLE,
      }),
    );
    return this.toConversationView(conversation, null, null);
  }

  async findAll(actor: AuthenticatedUser, options: PageOptions = {}) {
    const limit = pageSize(options.limit);
    const cursor = decodeCursor(options.cursor);
    const query = this.conversations
      .createQueryBuilder('conversation')
      .leftJoinAndSelect('conversation.space', 'space')
      .where('conversation.userId = :userId', { userId: actor.id });
    if (cursor) {
      query.andWhere(
        '(conversation.updatedAt < :cursorDate OR (conversation.updatedAt = :cursorDate AND conversation.id < :cursorId))',
        { cursorDate: cursor.date, cursorId: cursor.id },
      );
    }
    const rows = await query
      .orderBy('conversation.updatedAt', 'DESC')
      .addOrderBy('conversation.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const lastMessages = page.length
      ? await this.messages
          .createQueryBuilder('message')
          .distinctOn(['message.conversationId'])
          .where('message.conversationId IN (:...ids)', {
            ids: page.map((conversation) => conversation.id),
          })
          .orderBy('message.conversationId', 'ASC')
          .addOrderBy('message.createdAt', 'DESC')
          .addOrderBy('message.id', 'DESC')
          .getMany()
      : [];
    const previews = new Map(
      lastMessages.map((message) => [message.conversationId, message.content]),
    );
    const items = page.map((conversation) =>
      this.toConversationView(
        conversation,
        conversation.space?.name ?? null,
        previews.get(conversation.id) ?? null,
      ),
    );
    const last = page.at(-1);
    return {
      items,
      nextCursor:
        hasMore && last
          ? encodeCursor({ date: last.updatedAt.toISOString(), id: last.id })
          : null,
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const conversation = await this.requireConversation(id, actor.id);
    return this.toConversationView(
      conversation,
      conversation.space?.name ?? null,
      null,
    );
  }

  async update(
    id: string,
    dto: UpdateConversationDto,
    actor: AuthenticatedUser,
  ) {
    if (dto.title === undefined && dto.spaceId === undefined) {
      throw new BadRequestException('Aucune modification à enregistrer.');
    }
    const conversation = await this.requireConversation(id, actor.id);
    if (
      dto.spaceId !== undefined &&
      dto.spaceId !== conversation.spaceId &&
      dto.spaceId
    ) {
      await this.spaces.readableChatSources(dto.spaceId, actor);
    }
    if (dto.title !== undefined) conversation.title = dto.title.trim();
    if (dto.spaceId !== undefined) conversation.spaceId = dto.spaceId;
    const updated = await this.conversations.save(conversation);
    return this.toConversationView(updated, updated.space?.name ?? null, null);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.requireConversation(id, actor.id);
    await this.conversations.delete({ id, userId: actor.id });
  }

  async listMessages(
    conversationId: string,
    actor: AuthenticatedUser,
    options: PageOptions = {},
  ) {
    await this.requireConversation(conversationId, actor.id);
    const limit = pageSize(options.limit);
    const cursor = decodeCursor(options.cursor);
    const query = this.messages
      .createQueryBuilder('message')
      .where('message.conversationId = :conversationId', { conversationId });
    if (cursor) {
      query.andWhere(
        '(message.createdAt < :cursorDate OR (message.createdAt = :cursorDate AND message.id < :cursorId))',
        { cursorDate: cursor.date, cursorId: cursor.id },
      );
    }
    const rows = await query
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const oldest = page.at(-1);
    return {
      items: page.reverse().map((message) => this.toMessageView(message)),
      nextCursor:
        hasMore && oldest
          ? encodeCursor({
              date: oldest.createdAt.toISOString(),
              id: oldest.id,
            })
          : null,
    };
  }

  async listSavedMessages(actor: AuthenticatedUser, options: PageOptions = {}) {
    const limit = pageSize(options.limit);
    const cursor = decodeCursor(options.cursor);
    const query = this.messages
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .where('conversation.userId = :userId', { userId: actor.id })
      .andWhere('message.role = :role', { role: 'assistant' })
      .andWhere('message.saved = true');
    if (cursor) {
      query.andWhere(
        '(message.createdAt < :cursorDate OR (message.createdAt = :cursorDate AND message.id < :cursorId))',
        { cursorDate: cursor.date, cursorId: cursor.id },
      );
    }
    const rows = await query
      .orderBy('message.createdAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .take(limit + 1)
      .getMany();
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    const oldest = page.at(-1);
    return {
      items: page.map((message) => this.toMessageView(message)),
      nextCursor:
        hasMore && oldest
          ? encodeCursor({
              date: oldest.createdAt.toISOString(),
              id: oldest.id,
            })
          : null,
    };
  }

  /** Signalements de l'utilisateur, du plus récent au plus ancien, avec la question posée. */
  async listOwnReports(actor: AuthenticatedUser) {
    const { entities, raw } = await this.messages
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .addSelect('conversation.title', 'conversationTitle')
      .addSelect((subQuery) => this.selectQuestion(subQuery), 'question')
      .where('conversation.userId = :userId', { userId: actor.id })
      .andWhere('message.role = :role', { role: 'assistant' })
      .andWhere('message.reportedAt IS NOT NULL')
      .andWhere('message.reportHiddenAt IS NULL')
      .orderBy('message.reportedAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      .limit(MAX_PAGE_SIZE)
      .getRawAndEntities<{ question: string | null; conversationTitle: string }>();
    return {
      items: entities.map((message, index) => ({
        ...this.toMessageView(message),
        question: raw[index].question,
        conversationTitle: raw[index].conversationTitle,
      })),
    };
  }

  async setSaved(
    messageId: string,
    actor: AuthenticatedUser,
    saved: boolean,
  ): Promise<void> {
    const message = await this.requireAssistantMessage(messageId, actor.id);
    if (message.saved !== saved) {
      await this.messages.update({ id: message.id }, { saved });
    }
  }

  async report(
    messageId: string,
    actor: AuthenticatedUser,
    details?: { reason?: string; comment?: string },
  ): Promise<void> {
    const message = await this.requireAssistantMessage(messageId, actor.id);
    if (!message.reportedAt) {
      const { affected } = await this.messages.update(
        { id: message.id, reportedAt: IsNull() },
        {
          reportedAt: new Date(),
          reportReason: details?.reason ?? null,
          reportComment: details?.comment?.trim() || null,
          ...NOT_HANDLED,
        },
      );
      // Deux envois simultanés du même signalement : une seule alerte.
      if (affected) await this.alertNewReport(actor, details?.reason);
    }
  }

  private async alertNewReport(actor: AuthenticatedUser, reason?: string): Promise<void> {
    const author = await this.dataSource
      .getRepository(User)
      .findOneBy({ id: actor.id })
      .catch(() => null);
    const name = author ? `${author.firstName} ${author.lastName}`.trim() : actor.email;
    const label = reason ? REASON_LABELS[reason] : undefined;
    // L'école du compte, comme dans la liste des signalements.
    await this.notifications.notifyAdmins(author?.schoolId ?? actor.schoolId, {
      kind: 'warning',
      title: 'Nouveau signalement',
      message: `${name} a signalé une réponse de l’assistant${label ? ` : ${label}` : ''}.`,
      link: '/conversations',
    });
  }

  /** L'administration garde le signalement : seule la liste de l'étudiant change. */
  async hideOwnReport(messageId: string, actor: AuthenticatedUser): Promise<void> {
    const message = await this.requireAssistantMessage(messageId, actor.id);
    if (!message.reportedAt) throw new NotFoundException('Signalement introuvable.');
    if (!message.reportHandledAt) {
      throw new ConflictException(
        'Ce signalement n’a pas encore été traité par l’administration.',
      );
    }
    await this.messages.update({ id: message.id }, { reportHiddenAt: new Date() });
  }

  async handleReport(
    messageId: string,
    actor: AuthenticatedUser,
    dto: HandleReportDto,
  ): Promise<void> {
    await this.updateReport(messageId, actor, {
      reportCause: dto.cause,
      reportReply: dto.reply,
      reportHandledAt: new Date(),
      reportHandledBy: actor.id,
      // Une nouvelle réponse réapparaît chez l'étudiant.
      reportHiddenAt: null,
    });
  }

  dismissReport(messageId: string, actor: AuthenticatedUser): Promise<void> {
    return this.updateReport(messageId, actor, {
      reportedAt: null,
      reportReason: null,
      reportComment: null,
      ...NOT_HANDLED,
    });
  }

  /** Modifie un signalement visible par cet administrateur (son école, ou toutes). */
  private async updateReport(
    messageId: string,
    actor: AuthenticatedUser,
    changes: Partial<
      Pick<
        ConversationMessage,
        | 'reportedAt'
        | 'reportReason'
        | 'reportComment'
        | 'reportCause'
        | 'reportReply'
        | 'reportHandledAt'
        | 'reportHandledBy'
        | 'reportHiddenAt'
      >
    >,
  ): Promise<void> {
    const query = this.messages
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .innerJoin(User, 'user', 'user.id = conversation.userId')
      .where('message.id = :messageId', { messageId })
      .andWhere('message.role = :assistantRole', {
        assistantRole: 'assistant',
      })
      .andWhere('message.reportedAt IS NOT NULL');

    if (!actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (actor.schoolId) {
        query.andWhere('user.schoolId = :actorSchoolId', {
          actorSchoolId: actor.schoolId,
        });
      } else {
        query.andWhere('1 = 0');
      }
    }

    const report = await query.select('message.id').getOne();
    if (!report) throw new NotFoundException('Signalement introuvable.');

    const result = await this.messages.update(
      { id: report.id, role: 'assistant', reportedAt: Not(IsNull()) },
      changes,
    );
    if (!result.affected)
      throw new NotFoundException('Signalement introuvable.');
  }

  async listReportedMessages(
    actor: AuthenticatedUser,
    options: ReportsOptions = {},
  ) {
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    if (!Number.isInteger(page) || page < 1) {
      throw new BadRequestException('La page doit être supérieure à zéro.');
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new BadRequestException(
        `La limite doit être comprise entre 1 et ${MAX_PAGE_SIZE}.`,
      );
    }

    const from = options.from ? new Date(options.from) : undefined;
    const to = options.to ? new Date(options.to) : undefined;
    if (
      (from && !Number.isFinite(from.getTime())) ||
      (to && !Number.isFinite(to.getTime())) ||
      (from && to && from >= to)
    ) {
      throw new BadRequestException('La période de dates est invalide.');
    }

    const query = this.messages
      .createQueryBuilder('message')
      .innerJoin('message.conversation', 'conversation')
      .innerJoin(User, 'user', 'user.id = conversation.userId')
      .leftJoin('user.school', 'school')
      .leftJoin(User, 'handler', 'handler.id = message.reportHandledBy')
      .where('message.role = :assistantRole', { assistantRole: 'assistant' })
      .andWhere('message.reportedAt IS NOT NULL');

    if (actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (options.schoolId) {
        query.andWhere('user.schoolId = :schoolId', {
          schoolId: options.schoolId,
        });
      }
    } else if (actor.schoolId) {
      query.andWhere('user.schoolId = :actorSchoolId', {
        actorSchoolId: actor.schoolId,
      });
    } else {
      query.andWhere('1 = 0');
    }

    if (options.status === 'pending') query.andWhere('message.reportHandledAt IS NULL');
    if (options.status === 'handled') query.andWhere('message.reportHandledAt IS NOT NULL');
    if (from) query.andWhere('message.reportedAt >= :from', { from });
    if (to) query.andWhere('message.reportedAt < :to', { to });
    const search = options.search?.trim();
    if (search) {
      const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
      const searchPattern = `%${escapedSearch}%`;
      query.andWhere(
        new Brackets((filters) => {
          filters
            .where('user.email ILIKE :search', { search: searchPattern })
            .orWhere('user.firstName ILIKE :search')
            .orWhere('user.lastName ILIKE :search')
            .orWhere('conversation.title ILIKE :search')
            .orWhere('message.content ILIKE :search')
            .orWhere(
              `EXISTS (
                SELECT 1 FROM "conversation_messages" question
                WHERE question."conversationId" = conversation.id
                  AND question.role = 'user'
                  AND question.content ILIKE :search
              )`,
            );
        }),
      );
    }

    const total = await query.clone().getCount();
    const reports = await query
      .select('message.id', 'id')
      .addSelect('message.content', 'answer')
      .addSelect('message.reportedAt', 'reportedAt')
      .addSelect('message.createdAt', 'answeredAt')
      .addSelect('message.modelProvider', 'modelProvider')
      .addSelect('message.modelName', 'modelName')
      .addSelect('message.reportReason', 'reportReason')
      .addSelect('message.reportComment', 'reportComment')
      .addSelect('message.references', 'references')
      .addSelect('message.reportCause', 'reportCause')
      .addSelect('message.reportReply', 'reportReply')
      .addSelect('message.reportHandledAt', 'reportHandledAt')
      .addSelect(`NULLIF(CONCAT_WS(' ', handler.firstName, handler.lastName), '')`, 'handledByName')
      .addSelect('conversation.id', 'conversationId')
      .addSelect('conversation.title', 'conversationTitle')
      .addSelect('user.id', 'userId')
      .addSelect('user.email', 'userEmail')
      .addSelect('user.firstName', 'userFirstName')
      .addSelect('user.lastName', 'userLastName')
      .addSelect('school.name', 'schoolName')
      .addSelect((subQuery) => this.selectQuestion(subQuery), 'question')
      .orderBy('message.reportedAt', 'DESC')
      .addOrderBy('message.id', 'DESC')
      // Avec getRawMany et des jointures, TypeORM ignore skip/take : il faut offset/limit.
      .offset((page - 1) * limit)
      .limit(limit)
      .getRawMany<{
        id: string;
        answer: string;
        reportedAt: Date;
        answeredAt: Date;
        modelProvider: string | null;
        modelName: string | null;
        reportReason: string | null;
        reportComment: string | null;
        references: ChatReference[] | null;
        reportCause: string | null;
        reportReply: string | null;
        reportHandledAt: Date | null;
        handledByName: string | null;
        conversationId: string;
        conversationTitle: string;
        userId: string;
        userEmail: string;
        userFirstName: string;
        userLastName: string;
        schoolName: string | null;
        question: string | null;
      }>();

    return {
      items: reports.map((report) => ({
        id: report.id,
        question: report.question ?? 'Question précédente introuvable.',
        answer: report.answer,
        reportedAt: report.reportedAt,
        answeredAt: report.answeredAt,
        modelProvider: report.modelProvider,
        modelName: report.modelName,
        reason: report.reportReason,
        comment: report.reportComment,
        references: (report.references ?? []).map(
          ({ marker, documentName, version, page, excerpt, spaceName }) => ({
            marker,
            documentName,
            version,
            page,
            excerpt,
            spaceName: spaceName ?? null,
          }),
        ),
        status: report.reportHandledAt ? 'handled' : 'pending',
        cause: report.reportCause,
        reply: report.reportReply,
        handledAt: report.reportHandledAt,
        handledBy: report.handledByName,
        conversation: {
          id: report.conversationId,
          title: report.conversationTitle,
        },
        user: {
          id: report.userId,
          email: report.userEmail,
          firstName: report.userFirstName,
          lastName: report.userLastName,
          schoolName: report.schoolName,
        },
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  /** Dernière question posée avant la réponse « message ». */
  private selectQuestion(subQuery: SelectQueryBuilder<any>) {
    return subQuery
      .select('question.content')
      .from(ConversationMessage, 'question')
      .where('question.conversationId = conversation.id')
      .andWhere('question.role = :questionRole', { questionRole: 'user' })
      .andWhere('question.createdAt < message.createdAt')
      .orderBy('question.createdAt', 'DESC')
      .addOrderBy('question.id', 'DESC')
      .limit(1);
  }

  async prepareMessageStream(
    conversationId: string,
    question: string,
    actor: AuthenticatedUser,
    signal: AbortSignal,
    language?: ChatLanguage,
    clientMessageId?: string,
  ): Promise<AsyncIterable<SseEvent>> {
    const conversation = await this.requireConversation(
      conversationId,
      actor.id,
    );
    // Question déjà reçue (renvoyée après une coupure réseau) : on rejoue la réponse enregistrée.
    if (clientMessageId) {
      const replay = await this.replayDelivered(
        conversation.id,
        clientMessageId,
      );
      if (replay) return replay;
    }
    const accessible = await this.spaces.readableChatSources(
      conversation.spaceId,
      actor,
    );
    const spaces = accessible.map(({ space }) => space);
    const sources = accessible.flatMap(
      ({ sources: accessibleSources }) => accessibleSources,
    );
    const sourcesByVersion = new Map(
      sources.map((source) => [
        `${source.sourceKey}:${source.version}`,
        source,
      ]),
    );
    const recentMessages = await this.messages.find({
      where: { conversationId },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 12,
    });
    const history = recentMessages
      .reverse()
      .map((message) => ({ role: message.role, content: message.content }))
      .filter(
        (message): message is { role: 'user' | 'assistant'; content: string } =>
          message.role === 'user' || message.role === 'assistant',
      )
      .slice(-6);

    return this.runStream({
      conversation,
      question,
      actorId: actor.id,
      spaceNames: new Map(spaces.map((space) => [space.id, space.name])),
      spaceIds: spaces.map((space) => space.id),
      sourceIds: [...new Set(sources.map((source) => source.sourceKey))],
      sourcesByVersion,
      history,
      language,
      clientMessageId,
      signal,
    });
  }

  // Si la question portant cet identifiant a déjà été traitée, renvoie sa réponse sans rappeler le RAG.
  // Si seule la question avait été enregistrée (envoi interrompu), on la retire : elle sera refaite.
  private async replayDelivered(
    conversationId: string,
    clientMessageId: string,
  ): Promise<AsyncIterable<SseEvent> | null> {
    const question = await this.messages.findOne({
      where: { conversationId, role: 'user', clientMessageId },
    });
    if (!question) return null;
    const answer = await this.messages
      .createQueryBuilder('message')
      .where('message.conversationId = :conversationId', { conversationId })
      .andWhere('message.role = :role', { role: 'assistant' })
      .andWhere('message.createdAt >= :after', { after: question.createdAt })
      .orderBy('message.createdAt', 'ASC')
      .addOrderBy('message.id', 'ASC')
      .getOne();
    if (!answer) {
      await this.messages.delete({ id: question.id });
      return null;
    }
    return (async function* (): AsyncGenerator<SseEvent> {
      const ids = { userMessageId: question.id, messageId: answer.id };
      if (answer.status === 'insufficient') {
        yield { type: 'insufficient' };
      } else {
        if (answer.references.length > 0) {
          yield { type: 'references', references: answer.references };
        }
        yield { type: 'text', delta: answer.content };
      }
      yield {
        type: 'done',
        ...(answer.modelProvider ? { provider: answer.modelProvider } : {}),
        ...(answer.modelName ? { model: answer.modelName } : {}),
        ...ids,
      };
    })();
  }

  private async *runStream(params: {
    conversation: Conversation;
    question: string;
    actorId: string;
    spaceNames: Map<string, string>;
    spaceIds: string[];
    sourceIds: string[];
    sourcesByVersion: Map<string, DocumentSource>;
    history: { role: 'user' | 'assistant'; content: string }[];
    language?: ChatLanguage;
    clientMessageId?: string;
    signal: AbortSignal;
  }): AsyncGenerator<SseEvent> {
    if (params.signal.aborted) return;

    const startedAt = Date.now();
    let answer = '';
    let references: ChatReference[] = [];
    let status: ConversationMessageStatus = 'done';
    let completed = false;
    // Une erreur a déjà été signalée au client : on n'enregistre pas un échange à moitié fait.
    let errored = false;

    if (params.sourceIds.length === 0) {
      status = 'insufficient';
      yield { type: 'insufficient' };
      const ids = await this.persistExchange(
        params,
        insufficientAnswer(params.language),
        references,
        status,
        { provider: 'system', model: 'no_readable_sources' },
      );
      yield {
        type: 'done',
        provider: 'system',
        model: 'no_readable_sources',
        ...ids,
      };
      return;
    }

    let modelProvider: string | null = null;
    let modelName: string | null = null;
    const model = await this.aiModels.modelForChat();
    try {
      for await (const event of this.rag.streamChat({
        question: params.question,
        spaceIds: params.spaceIds,
        sourceIds: params.sourceIds,
        conversationId: params.conversation.id,
        history: params.history,
        ...(params.language
          ? {
              language: {
                code: params.language,
                name: CHAT_LANGUAGE_NAMES[params.language],
              },
            }
          : {}),
        ...(model ? { model } : {}),
        signal: params.signal,
      })) {
        if (params.signal.aborted) return;
        if (event.type === 'text') answer += event.delta;
        if (event.type === 'insufficient') status = 'insufficient';
        if (event.type === 'references') {
          references = event.references.flatMap((item, index) => {
            if (!isRecord(item)) return [];
            const citation = item;
            const sourceKey = citation.source_id;
            const version = Number(citation.version);
            if (typeof sourceKey !== 'string' || !Number.isInteger(version))
              return [];
            const source = params.sourcesByVersion.get(
              `${sourceKey}:${version}`,
            );
            if (!source) return [];
            if (
              typeof citation.space_id === 'string' &&
              citation.space_id !== source.spaceId
            ) {
              return [];
            }
            const page = citation.page;
            const chunkId = citation.chunk_id;
            if (typeof chunkId !== 'number') return [];
            const pageNumber =
              typeof page === 'number' && Number.isFinite(page) && page >= 1
                ? Math.floor(page)
                : null;
            return [
              {
                id: `${sourceKey}~${version}~${chunkId}~${pageNumber ?? 0}`,
                marker: index + 1,
                documentId: source.id,
                spaceId: source.spaceId,
                spaceName: params.spaceNames.get(source.spaceId) ?? null,
                documentName: source.title,
                version: String(version),
                kind: source.mimeType.startsWith('image/') ? 'image' : 'pdf',
                page: pageNumber,
                excerpt:
                  typeof citation.excerpt === 'string' ? citation.excerpt : '',
              },
            ];
          });
          yield { type: 'references', references };
          continue;
        }
        if (event.type === 'error') {
          errored = true;
          yield event;
          return;
        }
        if (event.type === 'done') {
          if (params.signal.aborted) return;
          modelProvider = event.provider ?? modelProvider;
          modelName = event.model ?? modelName;
          if (status === 'insufficient' && !modelProvider) {
            modelProvider = 'system';
            modelName = 'insufficient_evidence';
          }
          const content =
            status === 'insufficient'
              ? insufficientAnswer(params.language)
              : answer;
          if (!content.trim()) {
            errored = true;
            yield {
              type: 'error',
              code: 'EMPTY_CHAT_RESPONSE',
              message: 'Le service de génération a renvoyé une réponse vide.',
            };
            return;
          }
          const ids = await this.persistExchange(
            params,
            content,
            references,
            status,
            {
              provider: modelProvider,
              model: modelName,
            },
            {
              responseMs: Date.now() - startedAt,
              inputTokens: event.inputTokens,
              outputTokens: event.outputTokens,
            },
          );
          completed = true;
          yield {
            type: 'done',
            ...(modelProvider ? { provider: modelProvider } : {}),
            ...(modelName ? { model: modelName } : {}),
            ...ids,
          };
          return;
        }
        yield event;
      }
    } catch (error) {
      if (params.signal.aborted) return;
      errored = true;
      this.logger.error(
        `Flux de conversation échoué (${params.conversation.id}).`,
        error instanceof Error ? error.stack : String(error),
      );
      yield {
        type: 'error',
        code: 'CHAT_STREAM_FAILED',
        message:
          error instanceof ServiceUnavailableException
            ? 'Le service de génération est indisponible.'
            : 'La réponse n’a pas pu être générée. Réessayez.',
      };
      return;
    } finally {
      // L'utilisateur a arrêté la réponse (ou fermé l'application) : on garde la question et le
      // texte déjà reçu, pour que l'historique reste cohérent.
      if (params.signal.aborted && !completed && !errored) {
        await this.persistInterrupted(params, answer, references, status).catch(
          (error: unknown) =>
            this.logger.error(
              `Enregistrement d’une réponse interrompue impossible (${params.conversation.id}).`,
              error instanceof Error ? error.stack : String(error),
            ),
        );
      }
    }

    if (!completed && !params.signal.aborted) {
      yield {
        type: 'error',
        code: 'CHAT_STREAM_INTERRUPTED',
        message: 'Le flux s’est arrêté avant la fin de la réponse.',
      };
    }
  }

  private async persistInterrupted(
    params: {
      conversation: Conversation;
      question: string;
      actorId: string;
      language?: ChatLanguage;
      clientMessageId?: string;
    },
    answer: string,
    references: ChatReference[],
    status: ConversationMessageStatus,
  ): Promise<void> {
    const content =
      status === 'insufficient' ? insufficientAnswer(params.language) : answer;
    if (content.trim()) {
      await this.persistExchange(
        params,
        content,
        status === 'insufficient' ? [] : references,
        status,
        { provider: null, model: null },
      );
      return;
    }
    // Arrêt avant le premier mot : seule la question est gardée.
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(ConversationMessage).save(
        manager.getRepository(ConversationMessage).create({
          conversationId: params.conversation.id,
          role: 'user',
          status: 'done',
          content: params.question,
          references: [],
          saved: false,
          reportedAt: null,
          clientMessageId: params.clientMessageId ?? null,
          createdAt: new Date(),
        }),
      );
      await manager
        .getRepository(Conversation)
        .update(
          { id: params.conversation.id, userId: params.actorId },
          { updatedAt: new Date() },
        );
    });
  }

  private async persistExchange(
    params: {
      conversation: Conversation;
      question: string;
      actorId: string;
      clientMessageId?: string;
    },
    answer: string,
    references: ChatReference[],
    status: ConversationMessageStatus,
    model: { provider: string | null; model: string | null },
    metrics: AnswerMetrics = {},
  ): Promise<{ userMessageId: string; messageId: string }> {
    const createdAt = new Date();
    return this.dataSource.transaction(async (manager) => {
      const [userMessage, assistantMessage] = await manager
        .getRepository(ConversationMessage)
        .save([
        manager.getRepository(ConversationMessage).create({
          conversationId: params.conversation.id,
          role: 'user',
          status: 'done',
          content: params.question,
          references: [],
          saved: false,
          reportedAt: null,
          clientMessageId: params.clientMessageId ?? null,
          createdAt,
        }),
        manager.getRepository(ConversationMessage).create({
          conversationId: params.conversation.id,
          role: 'assistant',
          status,
          content: answer,
          modelProvider: model.provider,
          modelName: model.model,
          responseMs: metrics.responseMs ?? null,
          inputTokens: metrics.inputTokens ?? null,
          outputTokens: metrics.outputTokens ?? null,
          references,
          saved: false,
          reportedAt: null,
          createdAt: new Date(createdAt.getTime() + 1),
        }),
      ]);
      await manager
        .getRepository(Conversation)
        .update(
          { id: params.conversation.id, userId: params.actorId },
          { updatedAt: new Date() },
        );
      return { userMessageId: userMessage.id, messageId: assistantMessage.id };
    });
  }

  private async requireConversation(
    id: string,
    userId: string,
  ): Promise<Conversation> {
    const conversation = await this.conversations.findOne({
      where: { id, userId },
      relations: { space: true },
    });
    if (!conversation) throw new NotFoundException('Conversation introuvable.');
    return conversation;
  }

  private async requireAssistantMessage(
    id: string,
    userId: string,
  ): Promise<ConversationMessage> {
    const message = await this.messages
      .createQueryBuilder('message')
      .innerJoinAndSelect('message.conversation', 'conversation')
      .where('message.id = :id', { id })
      .andWhere('message.role = :role', { role: 'assistant' })
      .andWhere('conversation.userId = :userId', { userId })
      .getOne();
    if (!message) throw new NotFoundException('Réponse introuvable.');
    return message;
  }

  private toConversationView(
    conversation: Conversation,
    spaceName: string | null,
    preview: string | null,
  ) {
    return {
      id: conversation.id,
      userId: conversation.userId,
      title: conversation.title,
      spaceId: conversation.spaceId,
      spaceName: spaceName ?? conversation.space?.name ?? null,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      lastMessage: preview === null ? null : { preview: preview.slice(0, 240) },
    };
  }

  private toMessageView(message: ConversationMessage) {
    return {
      id: message.id,
      conversationId: message.conversationId,
      role: message.role,
      content: message.content,
      status: message.status,
      references: message.references,
      saved: message.saved,
      createdAt: message.createdAt,
      // La cause retenue et le nom de l'administrateur restent internes au portail.
      report: message.reportedAt
        ? {
            status: message.reportHandledAt ? 'handled' : 'pending',
            reason: message.reportReason,
            comment: message.reportComment,
            reportedAt: message.reportedAt,
            reply: message.reportReply,
            handledAt: message.reportHandledAt,
            hidden: message.reportHiddenAt !== null,
          }
        : null,
    };
  }
}
