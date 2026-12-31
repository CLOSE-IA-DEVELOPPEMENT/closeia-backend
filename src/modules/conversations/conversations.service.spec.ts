import { NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentSource } from '../spaces/entities/document-source.entity';
import { SpacesService } from '../spaces/spaces.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AiModelsService } from '../ai-models/ai-models.service';
import { RagService, type RagChatEvent } from '../../rag/rag.service';
import { ConversationsService } from './conversations.service';
import { ConversationMessage } from './entities/conversation-message.entity';
import { Conversation } from './entities/conversation.entity';

describe('ConversationsService streaming', () => {
  const conversationId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const sourceId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const spaceId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const actor: AuthenticatedUser = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    email: 'student@example.test',
    schoolId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    roles: ['STUDENT'],
    permissions: ['chat.use'],
    documentScopes: [],
    sessionId: 'session',
  };
  const conversation = {
    id: conversationId,
    userId: actor.id,
    spaceId,
    title: 'Nouvelle conversation',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    space: { name: 'Cours' },
  } as Conversation;
  const source = {
    id: sourceId,
    sourceKey: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    version: 2,
    spaceId,
    title: 'Cours.pdf',
    mimeType: 'application/pdf',
    status: 'AVAILABLE',
  } as DocumentSource;

  function createService(
    options: {
      conversationExists?: boolean;
      sources?: DocumentSource[];
      events?: RagChatEvent[];
      model?: string;
      existingQuestion?: Record<string, unknown> | null;
      existingAnswer?: Record<string, unknown> | null;
    } = {},
  ) {
    const conversationRepository = {
      findOne: jest
        .fn()
        .mockResolvedValue(
          options.conversationExists === false ? null : conversation,
        ),
    };
    const answerQuery: Record<string, jest.Mock> = {};
    for (const name of ['where', 'andWhere', 'orderBy', 'addOrderBy']) {
      answerQuery[name] = jest.fn(() => answerQuery);
    }
    answerQuery.getOne = jest.fn().mockResolvedValue(options.existingAnswer ?? null);
    const messageRepository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(options.existingQuestion ?? null),
      delete: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => answerQuery),
    };
    const messageWriter = {
      create: jest.fn((value) => value),
      save: jest
        .fn()
        .mockResolvedValue([{ id: 'user-message-id' }, { id: 'assistant-message-id' }]),
    };
    const conversationWriter = {
      update: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      getRepository: (
        entity: typeof Conversation | typeof ConversationMessage,
      ) =>
        entity === ConversationMessage ? messageWriter : conversationWriter,
    };
    const dataSource = {
      transaction: jest.fn(
        async <T>(callback: (manager: EntityManager) => Promise<T>) =>
          callback(manager as EntityManager),
      ),
    };
    const spaces = {
      readableChatSources: jest.fn().mockResolvedValue([
        {
          space: { id: spaceId, name: 'Cours' },
          sources: options.sources ?? [source],
        },
      ]),
    };
    const defaultEvents: RagChatEvent[] = [
      {
        type: 'references',
        references: [
          {
            source_id: source.sourceKey,
            space_id: spaceId,
            version: 2,
            chunk_id: 12,
            page: 3,
            excerpt: 'Extrait cité',
          },
        ],
      },
      { type: 'text', delta: 'Réponse ' },
      { type: 'text', delta: 'progressive.' },
      { type: 'done', provider: 'google', model: 'gemini-3.8-flash' },
    ];
    const rag = {
      streamChat: jest.fn(async function* () {
        yield* options.events ?? defaultEvents;
      }),
    };
    const service = new ConversationsService(
      conversationRepository as unknown as Repository<Conversation>,
      messageRepository as unknown as Repository<ConversationMessage>,
      dataSource as unknown as DataSource,
      spaces as unknown as SpacesService,
      rag as unknown as RagService,
      { modelForChat: jest.fn().mockResolvedValue(options.model) } as unknown as AiModelsService,
      { notifyAdmins: jest.fn() } as unknown as NotificationsService,
    );
    return { service, dataSource, messageWriter, messageRepository, spaces, rag };
  }

  it('relays RAG events and persists the exchange after completion', async () => {
    const { service, dataSource, messageWriter } = createService();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Où est le chapitre 3 ?',
      actor,
      new AbortController().signal,
    );
    const received: RagChatEvent[] = [];
    for await (const event of stream) received.push(event);

    expect(received.map((event) => event.type)).toEqual([
      'references',
      'text',
      'text',
      'done',
    ]);
    expect(received[0]).toMatchObject({
      type: 'references',
      references: [
        {
          id: `${source.sourceKey}~2~12~3`,
          documentId: sourceId,
          spaceId,
          spaceName: 'Cours',
          page: 3,
          excerpt: 'Extrait cité',
        },
      ],
    });
    expect(received.at(-1)).toMatchObject({
      type: 'done',
      userMessageId: 'user-message-id',
      messageId: 'assistant-message-id',
    });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(messageWriter.save).toHaveBeenCalledWith([
      expect.objectContaining({
        conversationId,
        role: 'user',
        content: 'Où est le chapitre 3 ?',
      }),
      expect.objectContaining({
        conversationId,
        role: 'assistant',
        content: 'Réponse progressive.',
        modelProvider: 'google',
        modelName: 'gemini-3.8-flash',
      }),
    ]);
  });

  it('persists an explicit insufficient-evidence answer when no sources are readable', async () => {
    const { service, messageWriter, rag } = createService({ sources: [] });
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question sans corpus',
      actor,
      new AbortController().signal,
    );
    const received: RagChatEvent[] = [];
    for await (const event of stream) received.push(event);

    expect(received.map((event) => event.type)).toEqual([
      'insufficient',
      'done',
    ]);
    expect(rag.streamChat).not.toHaveBeenCalled();
    expect(messageWriter.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'assistant',
          status: 'insufficient',
        }),
      ]),
    );
  });

  it('does not start RAG for a conversation owned by another user', async () => {
    const { service, spaces, rag } = createService({
      conversationExists: false,
    });

    await expect(
      service.prepareMessageStream(
        conversationId,
        'Question',
        actor,
        new AbortController().signal,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(spaces.readableChatSources).not.toHaveBeenCalled();
    expect(rag.streamChat).not.toHaveBeenCalled();
  });

  it('does not persist an exchange if the client has already aborted', async () => {
    const { service, dataSource } = createService({ sources: [] });
    const abort = new AbortController();
    abort.abort();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question',
      actor,
      abort.signal,
    );

    const received: RagChatEvent[] = [];
    for await (const event of stream) received.push(event);
    expect(received).toEqual([]);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('does not persist an exchange when RAG emits an error', async () => {
    const { service, dataSource } = createService({
      events: [
        {
          type: 'error',
          code: 'RAG_GENERATION_FAILED',
          message: 'failed',
        },
      ],
    });
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question',
      actor,
      new AbortController().signal,
    );
    const received: RagChatEvent[] = [];
    for await (const event of stream) received.push(event);

    expect(received).toEqual([
      {
        type: 'error',
        code: 'RAG_GENERATION_FAILED',
        message: 'failed',
      },
    ]);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('forwards the chosen answer language to RAG and localises the insufficient answer', async () => {
    const { service, rag } = createService();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Where is chapter 3?',
      actor,
      new AbortController().signal,
      'en',
    );
    for await (const event of stream) void event;
    expect(rag.streamChat).toHaveBeenCalledWith(
      expect.objectContaining({ language: { code: 'en', name: 'English' } }),
    );

    const empty = createService({ sources: [] });
    const insufficient = await empty.service.prepareMessageStream(
      conversationId,
      'Question',
      actor,
      new AbortController().signal,
      'en',
    );
    for await (const event of insufficient) void event;
    expect(empty.messageWriter.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          role: 'assistant',
          content: expect.stringContaining('I cannot find enough evidence'),
        }),
      ]),
    );
  });

  it('does not send any language when none is chosen', async () => {
    const { service, rag } = createService();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question',
      actor,
      new AbortController().signal,
    );
    for await (const event of stream) void event;
    expect(rag.streamChat.mock.calls[0][0]).not.toHaveProperty('language');
  });

  it('keeps the question and the partial answer when the user stops the answer', async () => {
    const { service, messageWriter } = createService({
      events: [
        { type: 'text', delta: 'Réponse ' },
        { type: 'text', delta: 'partielle' },
        { type: 'text', delta: ' jamais lue' },
        { type: 'done' },
      ],
    });
    const abort = new AbortController();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question coupée',
      actor,
      abort.signal,
    );
    let texts = 0;
    for await (const event of stream) {
      if (event.type === 'text') texts += 1;
      if (texts === 2) {
        abort.abort(); // l'utilisateur appuie sur « Arrêter »
        break; // le contrôleur arrête de lire le flux
      }
    }

    expect(messageWriter.save).toHaveBeenCalledWith([
      expect.objectContaining({ role: 'user', content: 'Question coupée' }),
      expect.objectContaining({
        role: 'assistant',
        content: 'Réponse partielle',
        status: 'done',
      }),
    ]);
  });

  it('keeps only the question when the user stops before the first word', async () => {
    const { service, messageWriter } = createService({
      events: [{ type: 'text', delta: 'trop tard' }, { type: 'done' }],
    });
    const abort = new AbortController();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question sans réponse',
      actor,
      abort.signal,
    );
    const iterator = stream[Symbol.asyncIterator]();
    const first = iterator.next();
    abort.abort();
    await first;
    await iterator.return?.();

    const saved = messageWriter.save.mock.calls.flatMap((call) => call[0]);
    expect(saved).toEqual([
      expect.objectContaining({ role: 'user', content: 'Question sans réponse' }),
    ]);
  });

  it('stores the client message id with the question', async () => {
    const { service, messageWriter } = createService();
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question hors ligne',
      actor,
      new AbortController().signal,
      undefined,
      'q_abc_123',
    );
    for await (const event of stream) void event;
    expect(messageWriter.create).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'user', clientMessageId: 'q_abc_123' }),
    );
  });

  it('replays the saved answer instead of calling the RAG again', async () => {
    const { service, rag, messageWriter } = createService({
      existingQuestion: { id: 'old-question', createdAt: new Date('2026-01-02') },
      existingAnswer: {
        id: 'old-answer',
        status: 'done',
        content: 'Réponse déjà enregistrée.',
        references: [{ id: 'r1', marker: 1 }],
        modelProvider: 'google',
        modelName: 'gemini',
      },
    });
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question renvoyée',
      actor,
      new AbortController().signal,
      undefined,
      'q_abc_123',
    );
    const received: RagChatEvent[] = [];
    for await (const event of stream) received.push(event);

    expect(rag.streamChat).not.toHaveBeenCalled();
    expect(messageWriter.save).not.toHaveBeenCalled();
    expect(received.map((event) => event.type)).toEqual(['references', 'text', 'done']);
    expect(received[2]).toMatchObject({
      type: 'done',
      userMessageId: 'old-question',
      messageId: 'old-answer',
    });
  });

  it('redoes a question whose answer was never saved', async () => {
    const { service, rag, messageRepository } = createService({
      existingQuestion: { id: 'orphan-question', createdAt: new Date('2026-01-02') },
      existingAnswer: null,
    });
    const stream = await service.prepareMessageStream(
      conversationId,
      'Question interrompue',
      actor,
      new AbortController().signal,
      undefined,
      'q_abc_123',
    );
    for await (const event of stream) void event;

    expect(messageRepository.delete).toHaveBeenCalledWith({ id: 'orphan-question' });
    expect(rag.streamChat).toHaveBeenCalled();
  });
});
