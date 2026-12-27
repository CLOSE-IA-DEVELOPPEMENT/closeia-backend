import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ConversationsService } from './conversations.service';
import { ReportedMessagesController } from './reported-messages.controller';

describe('ReportedMessagesController', () => {
  it('delegates report filters and authenticated scope to the service', async () => {
    const actor: AuthenticatedUser = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      email: 'admin@example.test',
      schoolId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      roles: ['SCHOOL_ADMIN'],
      permissions: ['conversations.read'],
      documentScopes: [],
      sessionId: 'session',
    };
    const query = { page: 2, limit: 20, from: '2026-12-01T00:00:00Z' };
    const listReportedMessages = jest.fn();
    const dismissReport = jest.fn().mockResolvedValue(undefined);
    const controller = new ReportedMessagesController({
      listReportedMessages,
      dismissReport,
    } as unknown as ConversationsService);

    await controller.listReports(actor, query);
    await controller.dismissReport(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      actor,
    );

    expect(listReportedMessages).toHaveBeenCalledWith(actor, query);
    expect(dismissReport).toHaveBeenCalledWith(
      'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      actor,
    );
  });
});
