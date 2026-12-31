import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource, SelectQueryBuilder, type Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from '../notifications/notifications.service';
import { AiModelsService } from '../ai-models/ai-models.service';
import { RagService } from '../../rag/rag.service';
import { SpacesService } from '../spaces/spaces.service';
import { ConversationsService } from './conversations.service';
import { ConversationMessage } from './entities/conversation-message.entity';
import { Conversation } from './entities/conversation.entity';

describe('ConversationsService reported messages', () => {
  const schoolId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const actor: AuthenticatedUser = {
    id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    email: 'admin@example.test',
    schoolId,
    roles: ['SCHOOL_ADMIN'],
    permissions: ['conversations.read'],
    documentScopes: [],
    sessionId: 'session',
  };
  const reportedAt = new Date('2026-12-12T10:20:00.000Z');
  const rawReport = {
    id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    answer: 'Réponse signalée',
    reportedAt,
    answeredAt: new Date('2026-12-12T10:19:59.000Z'),
    modelProvider: 'google',
    modelName: 'gemini-3.8-flash',
    conversationId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    conversationTitle: 'Question sur les examens',
    userId: actor.id,
    userEmail: actor.email,
    userFirstName: 'Awa',
    userLastName: 'Diallo',
    schoolName: 'Institut Exemple',
    reportReason: 'bad_source',
    reportComment: 'Mauvaise page citée',
    references: [
      {
        id: 'interne',
        marker: 1,
        documentId: 'interne',
        spaceId: 'interne',
        documentName: 'Calendrier.pdf',
        version: '2',
        kind: 'pdf',
        page: 3,
        excerpt: 'Examens en mai',
      },
    ],
    reportCause: null,
    reportReply: null,
    reportHandledAt: null,
    handledByName: null,
    question: 'Quelle est la date de l’examen ?',
  };

  function setup(reportFound = true) {
    const countQuery = { getCount: jest.fn().mockResolvedValue(1) };
    const reportQuery = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      clone: jest.fn().mockReturnValue(countQuery),
      getOne: jest
        .fn()
        .mockResolvedValue(reportFound ? { id: rawReport.id } : null),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn((selection: unknown) => {
        if (typeof selection === 'function') selection(questionQuery);
        return reportQuery;
      }),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([rawReport]),
    };
    const questionQuery = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
    };
    const messages = {
      createQueryBuilder: jest.fn((alias: string) =>
        alias === 'message' ? reportQuery : questionQuery,
      ),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const service = new ConversationsService(
      {} as Repository<Conversation>,
      messages as unknown as Repository<ConversationMessage>,
      {} as DataSource,
      {} as SpacesService,
      {} as RagService,
      {} as AiModelsService,
      {} as NotificationsService,
    );
    return { service, reportQuery, questionQuery, countQuery, messages };
  }

  it('returns the reported answer with its preceding question, user and model', async () => {
    const { service, reportQuery, questionQuery } = setup();

    const result = await service.listReportedMessages(actor, {
      page: 2,
      limit: 10,
      from: '2026-12-01T00:00:00.000Z',
      to: '2027-01-01T00:00:00.000Z',
      search: 'examen',
    });

    expect(result.items[0]).toEqual({
      id: rawReport.id,
      question: rawReport.question,
      answer: rawReport.answer,
      reportedAt,
      answeredAt: rawReport.answeredAt,
      modelProvider: 'google',
      modelName: 'gemini-3.8-flash',
      reason: 'bad_source',
      comment: 'Mauvaise page citée',
      references: [
        {
          marker: 1,
          documentName: 'Calendrier.pdf',
          version: '2',
          page: 3,
          excerpt: 'Examens en mai',
          spaceName: null,
        },
      ],
      status: 'pending',
      cause: null,
      reply: null,
      handledAt: null,
      handledBy: null,
      conversation: {
        id: rawReport.conversationId,
        title: rawReport.conversationTitle,
      },
      user: {
        id: actor.id,
        email: actor.email,
        firstName: 'Awa',
        lastName: 'Diallo',
        schoolName: 'Institut Exemple',
      },
    });
    expect(result.meta).toEqual({
      total: 1,
      page: 2,
      limit: 10,
      totalPages: 1,
    });
    expect(reportQuery.andWhere).toHaveBeenCalledWith(
      'user.schoolId = :actorSchoolId',
      { actorSchoolId: schoolId },
    );
    expect(reportQuery.offset).toHaveBeenCalledWith(10);
    expect(reportQuery.limit).toHaveBeenCalledWith(10);
    expect(questionQuery.andWhere).toHaveBeenCalledWith(
      'question.createdAt < message.createdAt',
    );
  });

  it('limits the generated SQL to the requested page', async () => {
    // Vraie requête TypeORM, sans connexion : un constructeur simulé ne verrait pas une limite ignorée.
    const dataSource = new DataSource({
      type: 'postgres',
      entities: [__dirname + '/../../**/*.entity.ts'],
    });
    await (
      dataSource as unknown as { buildMetadatas(): Promise<void> }
    ).buildMetadatas();
    let sql = '';
    const count = jest
      .spyOn(SelectQueryBuilder.prototype, 'getCount')
      .mockResolvedValue(45);
    const rows = jest
      .spyOn(SelectQueryBuilder.prototype, 'getRawMany')
      .mockImplementation(function (this: SelectQueryBuilder<object>) {
        sql = this.getQuery();
        return Promise.resolve([]);
      });

    try {
      const service = new ConversationsService(
        {} as Repository<Conversation>,
        dataSource.getRepository(ConversationMessage),
        dataSource,
        {} as SpacesService,
        {} as RagService,
        {} as AiModelsService,
        {} as NotificationsService,
      );
      const result = await service.listReportedMessages(actor, {
        page: 2,
        limit: 20,
      });

      expect(sql).toMatch(/LIMIT 20 OFFSET 20$/);
      expect(result.meta.totalPages).toBe(3);
    } finally {
      count.mockRestore();
      rows.mockRestore();
    }
  });

  it('rejects an invalid date range before querying reports', async () => {
    const { service, reportQuery } = setup();

    await expect(
      service.listReportedMessages(actor, {
        from: '2026-12-13T00:00:00.000Z',
        to: '2026-12-12T00:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(reportQuery.where).not.toHaveBeenCalled();
  });

  it('removes the report marker without deleting the conversation message', async () => {
    const { service, reportQuery, messages } = setup();

    await service.dismissReport(rawReport.id, actor);

    expect(reportQuery.andWhere).toHaveBeenCalledWith(
      'user.schoolId = :actorSchoolId',
      { actorSchoolId: schoolId },
    );
    expect(messages.update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: rawReport.id,
        role: 'assistant',
        reportedAt: expect.anything(),
      }),
      expect.objectContaining({
        reportedAt: null,
        reportReason: null,
        reportCause: null,
        reportHandledAt: null,
      }),
    );
  });

  it('records the cause, the reply and the administrator who handled a report', async () => {
    const { service, messages } = setup();

    await service.handleReport(rawReport.id, actor, {
      cause: 'model',
      reply: 'L’examen a lieu en mai.',
    });

    expect(messages.update).toHaveBeenCalledWith(expect.anything(), {
      reportCause: 'model',
      reportReply: 'L’examen a lieu en mai.',
      reportHandledAt: expect.any(Date),
      reportHandledBy: actor.id,
      reportHiddenAt: null,
    });
  });

  it.each([
    ['traité', { reportedAt, reportHandledAt: reportedAt }, null],
    ['en attente', { reportedAt, reportHandledAt: null }, ConflictException],
    ['jamais signalé', { reportedAt: null, reportHandledAt: null }, NotFoundException],
  ])('retrait par l’étudiant : %s', async (_label, state, error) => {
    const { service, messages } = setup();
    const query: Record<string, jest.Mock> = {};
    for (const name of ['innerJoinAndSelect', 'where', 'andWhere'])
      query[name] = jest.fn(() => query);
    query.getOne = jest.fn().mockResolvedValue({ id: rawReport.id, ...state });
    messages.createQueryBuilder.mockReturnValue(query as never);

    const result = service.hideOwnReport(rawReport.id, actor);

    if (error) {
      await expect(result).rejects.toBeInstanceOf(error);
      expect(messages.update).not.toHaveBeenCalled();
    } else {
      await result;
      expect(messages.update).toHaveBeenCalledWith(
        { id: rawReport.id },
        { reportHiddenAt: expect.any(Date) },
      );
    }
  });

  it('does not handle a report outside the administrator school scope', async () => {
    const { service, messages } = setup(false);

    await expect(
      service.handleReport(rawReport.id, actor, { cause: 'model', reply: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(messages.update).not.toHaveBeenCalled();
  });

  it('does not dismiss a report outside the administrator school scope', async () => {
    const { service, messages } = setup(false);

    await expect(
      service.dismissReport(rawReport.id, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(messages.update).not.toHaveBeenCalled();
  });
});
