import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentGroup } from '../groups/entities/document-group.entity';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { StorageService } from '../../storage/storage.service';
import { DocumentSource } from './entities/document-source.entity';
import { DocumentSpace, SpacePrivacy } from './entities/document-space.entity';
import { SpacesService } from './spaces.service';
import type { DataSource, Repository } from 'typeorm';
import { RagService } from '../../rag/rag.service';

describe('SpacesService access control', () => {
  const actor: AuthenticatedUser = {
    id: 'user-1',
    email: 'member@example.test',
    schoolId: 'school-1',
    roles: [RoleCode.Staff],
    permissions: ['spaces.read'],
    documentScopes: ['SCHOOL', 'ASSIGNED_SPACES'],
    sessionId: 'session-1',
  };
  const groupId = 'group-1';

  function makeService(
    space: Partial<DocumentSpace>,
    sources: Partial<DocumentSource>[] = [],
    memberGroupIds: string[] = [],
    hasUnassignedSources = false,
  ) {
    const spaceEntity = {
      id: 'space-1',
      schoolId: 'school-1',
      privacy: SpacePrivacy.SCHOOL,
      createdBy: 'owner-1',
      ...space,
    } as DocumentSpace;
    const sourceEntities = sources as DocumentSource[];
    const membershipQuery = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      getRawMany: jest
        .fn()
        .mockResolvedValue(memberGroupIds.map((id) => ({ id }))),
    };
    const sourceQuery = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getExists: jest.fn().mockResolvedValue(hasUnassignedSources),
    };
    const spacesRepository = {
      findOne: jest.fn().mockResolvedValue(spaceEntity),
    };
    const sourcesRepository = {
      find: jest.fn().mockResolvedValue(sourceEntities),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(sourceQuery),
    };
    const groupsRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(membershipQuery),
    };
    const schoolsRepository = {};
    const storage = {
      upload: jest.fn(),
      delete: jest.fn(),
      getFileUrl: jest.fn(),
    };
    const dataSource = {};
    const rag = {
      ingest: jest.fn().mockResolvedValue(true),
      deactivate: jest.fn().mockResolvedValue(true),
    };
    const service = new SpacesService(
      spacesRepository as unknown as Repository<DocumentSpace>,
      sourcesRepository as unknown as Repository<DocumentSource>,
      groupsRepository as unknown as Repository<DocumentGroup>,
      schoolsRepository as unknown as Repository<School>,
      storage as unknown as StorageService,
      dataSource as DataSource,
      rag as unknown as RagService,
    );
    return { service, storage };
  }

  it('only returns ungrouped school sources and sources assigned to the member', async () => {
    const { service } = makeService(
      {},
      [
        { id: 'public-source', groups: [] },
        { id: 'member-source', groups: [{ id: groupId } as DocumentGroup] },
        { id: 'other-source', groups: [{ id: 'group-2' } as DocumentGroup] },
      ],
      [groupId],
    );

    const result = await service.sourcesInSpace('space-1', actor);

    expect(result.map((source) => source.id)).toEqual([
      'public-source',
      'member-source',
    ]);
  });

  it('does not expose a private space to another school member', async () => {
    const { service } = makeService({
      privacy: SpacePrivacy.PRIVATE,
      createdBy: 'another-user',
    });
    await expect(
      service.sourcesInSpace('space-1', actor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not expose school-wide sources when the role lacks SCHOOL scope', async () => {
    const { service } = makeService({ privacy: SpacePrivacy.SCHOOL }, [
      { id: 'school-source', groups: [] },
    ]);

    await expect(
      service.sourcesInSpace('space-1', {
        ...actor,
        documentScopes: ['ASSIGNED_SPACES'],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('only exposes sources assigned to the user through groups when using ASSIGNED_SPACES scope', async () => {
    const { service } = makeService(
      { privacy: SpacePrivacy.GROUPS },
      [
        { id: 'member-source', groups: [{ id: groupId } as DocumentGroup] },
        { id: 'other-source', groups: [{ id: 'group-2' } as DocumentGroup] },
      ],
      [groupId],
      true,
    );

    const result = await service.sourcesInSpace('space-1', {
      ...actor,
      documentScopes: ['ASSIGNED_SPACES'],
    });

    expect(result.map((source) => source.id)).toEqual(['member-source']);
  });

  it('limits OWN_DOCUMENTS scope to sources uploaded by the current user', async () => {
    const { service } = makeService(
      { privacy: SpacePrivacy.PRIVATE, createdBy: actor.id },
      [
        { id: 'own-source', uploadedBy: actor.id, groups: [] },
        { id: 'other-source', uploadedBy: 'another-user', groups: [] },
      ],
    );

    const result = await service.sourcesInSpace('space-1', {
      ...actor,
      documentScopes: ['OWN_DOCUMENTS'],
    });

    expect(result.map((source) => source.id)).toEqual(['own-source']);
  });

  it('rejects uploads without a group in a group-restricted space', async () => {
    const { service, storage } = makeService({ privacy: SpacePrivacy.GROUPS });
    const file = {
      buffer: Buffer.from('%PDF-1.7'),
      mimetype: 'application/pdf',
      originalname: 'notes.pdf',
      size: 8,
    } as Express.Multer.File;

    await expect(
      service.upload('space-1', file, { groupIds: [] }, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('does not enable group-only privacy while a source is unassigned', async () => {
    const { service } = makeService({}, [], [], true);

    await expect(
      service.update('space-1', { privacy: SpacePrivacy.GROUPS }, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
