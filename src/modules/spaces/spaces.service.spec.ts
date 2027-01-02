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
import { AntivirusService } from '../../antivirus/antivirus.service';
import { NotificationsService } from '../notifications/notifications.service';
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
    className: string | null = null,
  ) {
    const spaceEntity = {
      id: 'space-1',
      schoolId: 'school-1',
      privacy: SpacePrivacy.SCHOOL,
      createdBy: 'owner-1',
      groups: [],
      ...space,
    } as DocumentSpace;
    const sourceEntities = sources as DocumentSource[];
    const spacesRepository = {
      findOne: jest.fn().mockResolvedValue(spaceEntity),
    };
    const sourcesRepository = {
      find: jest.fn().mockResolvedValue(sourceEntities),
      findOne: jest.fn(),
    };
    const groupsRepository = {
      findBy: jest.fn((criteria: { id: string }[]) => Promise.resolve(criteria)),
    };
    const schoolsRepository = {};
    const storage = {
      upload: jest.fn(),
      delete: jest.fn(),
      getFileUrl: jest.fn(),
      download: jest.fn().mockResolvedValue(Buffer.from('%PDF-')),
    };
    const dataSource = {
      getRepository: () => ({
        findOne: jest.fn().mockResolvedValue({
          className,
          groups: memberGroupIds.map((id) => ({
            id,
            isActive: true,
            schoolId: 'school-1',
          })),
        }),
      }),
    };
    const rag = {
      ingest: jest.fn().mockResolvedValue({ indexed: true }),
      deactivate: jest.fn().mockResolvedValue(true),
      locate: jest.fn().mockResolvedValue({ image: Buffer.from('png'), count: 1, page: 2, pageCount: 3, focusY: 0.4 }),
    };
    const antivirus = { assertClean: jest.fn() };
    const notifications = { notifyAdmins: jest.fn(), createForUser: jest.fn() };
    const service = new SpacesService(
      spacesRepository as unknown as Repository<DocumentSpace>,
      sourcesRepository as unknown as Repository<DocumentSource>,
      groupsRepository as unknown as Repository<DocumentGroup>,
      schoolsRepository as unknown as Repository<School>,
      storage as unknown as StorageService,
      dataSource as unknown as DataSource,
      rag as unknown as RagService,
      antivirus as unknown as AntivirusService,
      notifications as unknown as NotificationsService,
    );
    return { service, storage, rag, sourcesRepository };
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

  it('locates a cited passage in the requested version', async () => {
    const { service, storage, rag, sourcesRepository } = makeService({}, [{ id: 'source-1', groups: [] }]);
    sourcesRepository.findOne.mockResolvedValue({
      id: 'source-1', sourceKey: 'key-1', storageKey: 'stored/v2', mimeType: 'application/pdf', originalName: 'cours.pdf', groups: [],
    });

    const located = await service.locate('space-1', 'source-1', { version: 2, page: 2, excerpt: 'passage' }, actor);

    expect(located.count).toBe(1);
    expect(sourcesRepository.findOne.mock.calls[1]).toMatchObject([{ where: { sourceKey: 'key-1', version: 2 } }]);
    expect(storage.download).toHaveBeenCalledWith('stored/v2');
    expect(rag.locate).toHaveBeenCalledWith(expect.objectContaining({ page: 2, excerpt: 'passage' }));
  });

  it('never reads the file when the source is reserved for another group', async () => {
    const { service, storage, rag, sourcesRepository } = makeService({}, [{ id: 'public', groups: [] }], [groupId]);
    sourcesRepository.findOne.mockResolvedValue({
      id: 'source-1', sourceKey: 'key-1', storageKey: 'stored/v1', groups: [{ id: 'group-2' }],
    });

    await expect(
      service.locate('space-1', 'source-1', { page: 1, excerpt: 'passage' }, actor),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.download).not.toHaveBeenCalled();
    expect(rag.locate).not.toHaveBeenCalled();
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
      { privacy: SpacePrivacy.GROUPS, groups: [{ id: groupId } as DocumentGroup] },
      [
        { id: 'member-source', groups: [{ id: groupId } as DocumentGroup] },
        { id: 'other-source', groups: [{ id: 'group-2' } as DocumentGroup] },
      ],
      [groupId],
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

  const group = (id: string) => ({ id }) as DocumentGroup;
  const pdf = {
    buffer: Buffer.from('%PDF-1.7'),
    mimetype: 'application/pdf',
    originalname: 'notes.pdf',
    size: 8,
  } as Express.Multer.File;

  it('opens a group space to its members only, and all its sources by default', async () => {
    const space = { privacy: SpacePrivacy.GROUPS, groups: [group(groupId)] };
    const sources = [{ id: 'common', groups: [] }];

    const member = makeService(space, sources, [groupId]).service;
    expect(await member.sourcesInSpace('space-1', actor)).toHaveLength(1);

    const outsider = makeService(space, sources, ['group-2']).service;
    await expect(
      outsider.sourcesInSpace('space-1', actor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('restricts a source to its classes and roles', async () => {
    const { service } = makeService(
      {},
      [
        { id: 'my-class', groups: [], classNames: ['3E  a'], roleCodes: [] },
        { id: 'other-class', groups: [], classNames: ['Form 4'], roleCodes: [] },
        { id: 'my-role', groups: [], classNames: [], roleCodes: [RoleCode.Staff] },
        { id: 'other-role', groups: [], classNames: [], roleCodes: ['STUDENT'] },
      ],
      [],
      '3e A',
    );
    const result = await service.sourcesInSpace('space-1', actor);
    expect(result.map((source) => source.id)).toEqual(['my-class', 'my-role']);
  });

  it('does not let a targeted class bypass the groups that own the space', async () => {
    const { service } = makeService(
      { privacy: SpacePrivacy.GROUPS, groups: [group(groupId)] },
      [{ id: 'x', groups: [], classNames: ['3e A'], roleCodes: [] }],
      [],
      '3e A',
    );
    await expect(
      service.sourcesInSpace('space-1', actor),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('hides the names of groups the reader does not belong to', async () => {
    const { service } = makeService(
      {},
      [{ id: 'shared', groups: [group(groupId), group('group-2')] }],
      [groupId],
    );
    const [source] = await service.sourcesInSpace('space-1', actor);
    expect(source.groups).toEqual([group(groupId)]);
  });

  it('refuses to share a source of a private space, or outside the groups of its space', async () => {
    const { service, storage } = makeService({ privacy: SpacePrivacy.PRIVATE });
    await expect(
      service.upload('space-1', pdf, { groupIds: [groupId] }, actor),
    ).rejects.toThrow(/espace privé/);

    const grouped = makeService({
      privacy: SpacePrivacy.GROUPS,
      groups: [group(groupId)],
    });
    await expect(
      grouped.service.upload('space-1', pdf, { groupIds: ['group-2'] }, actor),
    ).rejects.toThrow(/groupes de son espace/);
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('requires the owning groups when a space becomes group-only', async () => {
    const { service } = makeService({});
    await expect(
      service.update('space-1', { privacy: SpacePrivacy.GROUPS }, actor),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
