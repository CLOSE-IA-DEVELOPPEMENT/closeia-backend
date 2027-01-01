import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { AuditService, type AuditEntry } from './audit.service';
import type { AuditLog } from './entities/audit-log.entity';

const schoolId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherSchoolId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

const actor = (overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser => ({
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'admin@example.test',
  schoolId,
  roles: ['SCHOOL_ADMIN'],
  permissions: ['audit.read'],
  documentScopes: [],
  sessionId: 'session',
  ...overrides,
});

const entry = (overrides: Partial<AuditEntry> = {}): AuditEntry => ({
  actorId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  actorEmail: 'admin@example.test',
  schoolId,
  action: 'users.create',
  resourceType: 'user',
  resourceId: null,
  resourceLabel: null,
  outcome: 'SUCCESS',
  statusCode: 201,
  fields: [],
  ip: null,
  userAgent: null,
  ...overrides,
});

function setup(rows: unknown[] = [], total = rows.length) {
  const builder: Record<string, jest.Mock> = {};
  for (const method of [
    'leftJoin', 'where', 'andWhere', 'select', 'addSelect',
    'orderBy', 'addOrderBy', 'offset', 'limit', 'clone',
  ]) {
    builder[method] = jest.fn(() => builder);
  }
  builder.getCount = jest.fn().mockResolvedValue(total);
  builder.getRawMany = jest.fn().mockResolvedValue(rows);
  const logs = {
    createQueryBuilder: jest.fn(() => builder),
    insert: jest.fn().mockResolvedValue(undefined),
    count: jest.fn(),
  };
  const users = { findOne: jest.fn().mockResolvedValue(null) };
  const service = new AuditService(
    logs as unknown as Repository<never>,
    users as unknown as Repository<never>,
    { get: () => undefined } as unknown as ConfigService,
  );
  return { service, builder, logs, users };
}

/** Journal signé, gardé en mémoire. */
function setupSigned(secret: string | undefined = 's'.repeat(32), rows: AuditLog[] = []) {
  const signed = () => rows.filter((row) => row.sequence !== null);
  const manager = {
    query: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(() => Promise.resolve(signed().at(-1) ?? null)),
    insert: jest.fn((_entity: unknown, row: AuditLog) => {
      rows.push(row);
      return Promise.resolve();
    }),
  };
  const logs = {
    manager: { transaction: (work: (m: typeof manager) => Promise<void>) => work(manager) },
    count: jest.fn(() => Promise.resolve(rows.length - signed().length)),
    find: jest.fn((options: { where: { sequence: { value: number } }; take: number }) =>
      Promise.resolve(
        signed()
          .filter((row) => row.sequence! > options.where.sequence.value)
          .slice(0, options.take),
      ),
    ),
  };
  const service = new AuditService(
    logs as unknown as Repository<never>,
    { findOne: jest.fn() } as unknown as Repository<never>,
    { get: () => secret } as unknown as ConfigService,
  );
  return { service, rows };
}

describe('AuditService integrity', () => {
  const platform = actor({ roles: ['PLATFORM_ADMIN'], schoolId: null });

  async function threeLogs() {
    const context = setupSigned();
    for (const action of ['users.create', 'users.update', 'users.delete']) {
      await context.service.record(entry({ action }));
    }
    return context;
  }

  it('chains every entry to the previous one', async () => {
    const { service, rows } = await threeLogs();
    expect(rows.map((row) => row.sequence)).toEqual([1, 2, 3]);
    expect(rows[1].previousHash).toBe(rows[0].hash);
    await expect(service.verifyIntegrity(platform)).resolves.toEqual({
      status: 'INTACT', checked: 3, unsigned: 0, brokenAt: null,
    });
  });

  it('checks a log longer than one batch', async () => {
    const { service } = setupSigned();
    for (let i = 0; i < 1001; i++) await service.record(entry());
    await expect(service.verifyIntegrity(platform)).resolves.toMatchObject({
      status: 'INTACT', checked: 1001,
    });
  });

  it('detects a modified entry', async () => {
    const { service, rows } = await threeLogs();
    rows[1].actorEmail = 'someone.else@example.test';
    await expect(service.verifyIntegrity(platform)).resolves.toMatchObject({
      status: 'ALTERED', checked: 1, brokenAt: { id: rows[1].id },
    });
  });

  it('detects a removed entry', async () => {
    const { service, rows } = await threeLogs();
    rows.splice(1, 1);
    await expect(service.verifyIntegrity(platform)).resolves.toMatchObject({
      status: 'ALTERED', checked: 1, brokenAt: { id: rows[1].id },
    });
  });

  it('detects an entry signed with another key', async () => {
    const { rows } = await threeLogs();
    const { service } = setupSigned('x'.repeat(32), rows);
    await expect(service.verifyIntegrity(platform)).resolves.toMatchObject({
      status: 'ALTERED', checked: 0,
    });
  });

  it('is reserved to platform administrators', async () => {
    const { service } = await threeLogs();
    await expect(service.verifyIntegrity(actor())).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('AuditService', () => {
  it('still logs, unsigned, without a signing key', async () => {
    const { service, logs } = setup();
    logs.count = jest.fn().mockResolvedValue(4);
    await service.record(entry());
    expect(logs.insert).toHaveBeenCalled();
    await expect(
      service.verifyIntegrity(actor({ roles: ['PLATFORM_ADMIN'] })),
    ).resolves.toEqual({ status: 'DISABLED', checked: 0, unsigned: 4, brokenAt: null });
  });

  it('restricts a school administrator to their own school', async () => {
    const { service, builder } = setup();
    await service.findAll(actor(), { page: 1, limit: 20, schoolId: otherSchoolId });
    expect(builder.andWhere).toHaveBeenCalledWith('log.schoolId = :schoolId', { schoolId });
  });

  it('returns nothing to a non-platform actor without a school', async () => {
    const { service, builder } = setup();
    await service.findAll(actor({ schoolId: null }), { page: 1, limit: 20 });
    expect(builder.andWhere).toHaveBeenCalledWith('1 = 0');
  });

  it('lets a platform administrator read everything or filter by school', async () => {
    const platform = actor({ roles: ['PLATFORM_ADMIN'], schoolId: null });
    const all = setup();
    await all.service.findAll(platform, { page: 1, limit: 20 });
    expect(all.builder.andWhere).not.toHaveBeenCalled();

    const filtered = setup();
    await filtered.service.findAll(platform, { page: 1, limit: 20, schoolId: otherSchoolId });
    expect(filtered.builder.andWhere).toHaveBeenCalledWith('log.schoolId = :schoolId', {
      schoolId: otherSchoolId,
    });
  });

  it('paginates and maps the actor and school', async () => {
    const { service, builder } = setup(
      [
        {
          id: '1', action: 'users.create', actorId: 'a', actorEmail: 'awa@example.test',
          firstName: 'Awa', lastName: 'Diallo', schoolId, schoolName: 'Institut',
        },
      ],
      41,
    );
    const page = await service.findAll(actor(), { page: 3, limit: 20 });
    expect(builder.offset).toHaveBeenCalledWith(40);
    expect(builder.limit).toHaveBeenCalledWith(20);
    expect(page.meta).toEqual({ total: 41, page: 3, limit: 20, totalPages: 3 });
    expect(page.items[0]).toMatchObject({
      actor: { email: 'awa@example.test', fullName: 'Awa Diallo' },
      school: { id: schoolId, name: 'Institut' },
    });
  });

  it('rejects an inverted date range', async () => {
    const { service } = setup();
    await expect(
      service.findAll(actor(), { page: 1, limit: 20, from: '2026-12-02', to: '2026-12-01' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('attaches a refused login to the targeted account', async () => {
    const { service, logs, users } = setup();
    users.findOne.mockResolvedValue({ id: 'target', schoolId });
    await service.record(entry({ actorId: null, schoolId: null, outcome: 'FAILURE' }));
    expect(logs.insert).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'target', schoolId }),
    );
  });

  it('never throws when the log cannot be written', async () => {
    const { service, logs } = setup();
    jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
    logs.insert.mockRejectedValue(new Error('database down'));
    await expect(service.record(entry())).resolves.toBeUndefined();
  });
});
