import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { PERMISSIONS_KEY } from '../../common/decorators/permissions.decorator';
import { AuditController } from './audit.controller';
import type { AuditService } from './audit.service';

describe('AuditController', () => {
  it('requires the audit.read permission', () => {
    expect(Reflect.getMetadata(PERMISSIONS_KEY, AuditController)).toEqual(['audit.read']);
  });

  it('passes the authenticated scope and filters to the service', () => {
    const findAll = jest.fn();
    const controller = new AuditController({ findAll } as unknown as AuditService);
    const actor = { id: 'actor' } as AuthenticatedUser;
    const query = { page: 2, limit: 20 };

    controller.findAll(actor, query);

    expect(findAll).toHaveBeenCalledWith(actor, query);
  });
});
