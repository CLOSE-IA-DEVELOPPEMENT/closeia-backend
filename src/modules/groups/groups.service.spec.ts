import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { User, UserStatus } from '../users/entities/user.entity';
import { DocumentGroup } from './entities/document-group.entity';
import { GroupsService } from './groups.service';
import type { Repository } from 'typeorm';

describe('GroupsService Excel member import', () => {
  const actor: AuthenticatedUser = {
    id: 'admin-1',
    email: 'admin@example.test',
    schoolId: 'school-1',
    roles: [RoleCode.SchoolAdmin],
    permissions: ['groups.read', 'groups.write'],
    documentScopes: [],
    sessionId: 'session-1',
  };
  const group = {
    id: 'group-1',
    schoolId: 'school-1',
    isActive: true,
  } as DocumentGroup;

  async function excelFile(rows: unknown[][], header = ['email']): Promise<Express.Multer.File> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Membres');
    sheet.addRow(header);
    rows.forEach((row) => sheet.addRow(row));
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return {
      originalname: 'membres.xlsx',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: buffer.length,
      buffer,
    } as Express.Multer.File;
  }

  function makeService(eligibleUsers: Partial<User>[] = [], insertedIds: string[] = []) {
    const insertBuilder = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      returning: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ raw: insertedIds.map((userId) => ({ userId })) }),
    };
    const manager = { createQueryBuilder: jest.fn().mockReturnValue(insertBuilder) };
    const groups = {
      findOneBy: jest.fn().mockResolvedValue(group),
      manager,
    };
    const users = {
      find: jest.fn()
        .mockResolvedValueOnce(eligibleUsers)
        .mockResolvedValueOnce([]),
    };
    const service = new GroupsService(
      groups as unknown as Repository<DocumentGroup>,
      users as unknown as Repository<User>,
      {} as Repository<School>,
    );
    return { service, groups, users, insertBuilder };
  }

  it('creates a blank Excel template with an email header', async () => {
    const { service } = makeService();

    const template = await service.createMembersTemplate();
    const workbook = new ExcelJS.Workbook();
    const workbookBytes = new Uint8Array(template.byteLength);
    workbookBytes.set(template);
    await workbook.xlsx.load(workbookBytes.buffer);

    expect(workbook.worksheets[0].getCell('A1').text).toBe('email');
    expect(workbook.worksheets[0].getCell('A2').text).toBe('');
  });

  it('adds existing active school accounts and reports unknown addresses without creating accounts', async () => {
    const { service, users, insertBuilder } = makeService(
      [{ id: 'user-1', email: 'present@example.test', status: UserStatus.ACTIVE }],
      ['user-1'],
    );
    const file = await excelFile([
      ['present@example.test'],
      ['missing@example.test'],
    ]);

    const result = await service.importMembersFromExcel('group-1', file, actor);

    expect(result.addedCount).toBe(1);
    expect(result.ignoredCount).toBe(1);
    expect(result.issues[0].email).toBe('missing@example.test');
    expect(users.find).toHaveBeenCalledTimes(2);
    expect(insertBuilder.values).toHaveBeenCalledWith([{ groupId: 'group-1', userId: 'user-1' }]);
  });

  it('rejects workbooks without the required email column', async () => {
    const { service } = makeService();
    const file = await excelFile([['Person']], ['nom']);

    await expect(service.importMembersFromExcel('group-1', file, actor))
      .rejects.toBeInstanceOf(BadRequestException);
  });
});
