import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { DocumentSource } from '../spaces/entities/document-source.entity';
import type { SpacesService } from '../spaces/spaces.service';
import type { Equipment } from './entities/equipment.entity';
import { EquipmentsService } from './equipments.service';

const manual = '11111111-1111-4111-8111-111111111111';
const secret = '22222222-2222-4222-8222-222222222222';

const actor = (permissions: string[]): AuthenticatedUser => ({
  id: 'user', email: 'user@example.test', schoolId: 'school', roles: [],
  permissions, documentScopes: [], sessionId: 'session',
});
const student = actor(['spaces.read', 'chat.use']);
const manager = actor(['spaces.read', 'spaces.write', 'chat.use']);

const source = (sourceKey: string): DocumentSource =>
  ({
    id: `id-${sourceKey}`, sourceKey, version: 2, title: 'Notice', mimeType: 'application/pdf',
  }) as DocumentSource;

const step = { title: 'Allumer', instruction: 'Appuyer sur le bouton.' };

function setup(stored: Partial<Equipment> | null, readable: string[] = [manual]) {
  const repository = {
    find: jest.fn().mockResolvedValue(stored ? [stored] : []),
    findOne: jest.fn().mockResolvedValue(stored),
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: object) => Promise.resolve({ id: 'eq', ...value })),
    update: jest.fn(),
  };
  const spaces = { sourcesInSpace: jest.fn().mockResolvedValue(readable.map(source)) };
  const service = new EquipmentsService(
    repository as unknown as Repository<Equipment>,
    spaces as unknown as SpacesService,
  );
  return { service, repository, spaces };
}

const equipment = (overrides: Partial<Equipment> = {}): Partial<Equipment> => ({
  id: 'eq', spaceId: 'space', name: 'Projecteur', description: null, location: null,
  sourceKeys: [manual], steps: [], ...overrides,
});

describe('EquipmentsService', () => {
  it('creates an equipment with its steps and proofs', async () => {
    const { service } = setup(null);
    const created = await service.create(
      'space',
      {
        name: 'Projecteur',
        sourceKeys: [manual],
        steps: [{ ...step, sourceKey: manual, page: 4 }, { ...step, page: 9 }],
      },
      manager,
    );
    expect(created.qrPayload).toBe('closeia:equipment:eq');
    expect(created.documents).toHaveLength(1);
    expect(created.steps[0]).toMatchObject({ warning: null, proof: { version: 2, page: 4 } });
    expect(created.steps[1].proof).toBeNull();
    expect(created.steps[0].id).not.toBe(created.steps[1].id);
  });

  it('refuses a document from another space', async () => {
    const { service } = setup(null);
    await expect(
      service.create('space', { name: 'Projecteur', sourceKeys: [secret] }, manager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses a proof that is not linked to the equipment', async () => {
    const { service } = setup(null);
    await expect(
      service.create('space', { name: 'P', steps: [{ ...step, sourceKey: manual }] }, manager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('keeps the identifier of an edited step, once', async () => {
    const { service } = setup(
      equipment({ steps: [{ id: 's1', ...step, warning: null, sourceKey: null, page: null }] }),
    );
    const updated = await service.update(
      'eq',
      { steps: [{ id: 's1', ...step, title: 'Démarrer' }, { id: 's1', ...step }, { id: 'x', ...step }] },
      manager,
    );
    expect(updated.steps[0]).toMatchObject({ id: 's1', title: 'Démarrer' });
    expect(new Set(updated.steps.map(({ id }) => id)).size).toBe(3);
    expect(updated.steps[2].id).not.toBe('x');
  });

  it('hides an equipment whose documents are all forbidden', async () => {
    const forbidden = setup(equipment({ sourceKeys: [secret] }));
    await expect(forbidden.service.findOne('eq', student)).rejects.toBeInstanceOf(NotFoundException);
    await expect(forbidden.service.findInSpace('space', student)).resolves.toEqual([]);
    await expect(forbidden.service.findOne('eq', manager)).resolves.toMatchObject({ id: 'eq' });
  });

  it('does not reveal forbidden documents or proofs', async () => {
    const { service } = setup(
      equipment({
        sourceKeys: [manual, secret],
        steps: [{ id: 's1', ...step, warning: null, sourceKey: secret, page: 1 }],
      }),
    );
    const view = await service.findOne('eq', student);
    expect(view.documents.map(({ sourceKey }) => sourceKey)).toEqual([manual]);
    expect(view.steps[0].proof).toBeNull();
    expect(JSON.stringify(view)).not.toContain(secret);
  });

  it('answers the same way for a forbidden space and a missing equipment', async () => {
    const forbidden = setup(equipment());
    forbidden.spaces.sourcesInSpace.mockRejectedValue(new NotFoundException('Espace introuvable.'));
    await expect(forbidden.service.findOne('eq', student)).rejects.toThrow('Équipement introuvable.');
    await expect(setup(null).service.findOne('eq', student)).rejects.toThrow(
      'Équipement introuvable.',
    );
  });

  it('generates a printable QR code', async () => {
    const { service } = setup(equipment());
    await expect(service.qrCode('eq', manager)).resolves.toContain('<svg');
  });
});
