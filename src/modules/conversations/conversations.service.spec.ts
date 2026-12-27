import { NotFoundException } from '@nestjs/common';
import type { DataSource, EntityManager, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentSource } from '../spaces/entities/document-source.entity';
import { SpacesService } from '../spaces/spaces.service';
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
    } = {},
  ) {
    const conversationRepository = {
      findOne: jest
        .fn()
        .mockResolvedValue(
          options.conversationExists === false ? null : conversation,
        ),
    };
    const messageRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    const messageWriter = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue(undefined),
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
        async (callback: (manager: EntityManager) => Promise<void>) =>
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
    );
    return { service, dataSource, messageWriter, spaces, rag };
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
          page: 3,
          excerpt: 'Extrait cité',
        },
      ],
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
});
