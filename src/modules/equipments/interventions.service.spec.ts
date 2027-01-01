import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { StorageService } from '../../storage/storage.service';
import type { EquipmentIntervention } from './entities/equipment-intervention.entity';
import type { EquipmentsService } from './equipments.service';
import { InterventionsService } from './interventions.service';

const user = (id: string, permissions = ['spaces.read']) =>
  ({ id, permissions }) as AuthenticatedUser;
const owner = user('owner');
const photo = (bytes: number[]) => ({ buffer: Buffer.from(bytes) }) as Express.Multer.File;
const jpeg = photo([0xff, 0xd8, 0xff, 0xe0]);

function setup(overrides: Partial<EquipmentIntervention> | null = {}) {
  const row = overrides && {
    id: 'i1', equipmentId: 'eq', equipmentName: 'Projecteur', userId: 'owner',
    confirmedSteps: [], photos: [], note: null, completedAt: null, ...overrides,
  };
  const find = (options: { where: { userId?: string } }) =>
    Promise.resolve(row && (options.where.userId ?? row.userId) === row.userId ? { ...row } : null);
  const manager = {
    findOne: jest.fn((_entity: unknown, options: { where: { userId?: string } }) => find(options)),
    save: jest.fn((_entity: unknown, value: object) => Promise.resolve(value)),
  };
  const repository = {
    findOne: jest.fn(find),
    findAndCount: jest.fn().mockResolvedValue([[], 0]),
    create: jest.fn((value: unknown) => value),
    save: jest.fn((value: object) => Promise.resolve({ id: 'new', ...value })),
    manager: { transaction: (work: (m: typeof manager) => unknown) => work(manager) },
  };
  const equipments = {
    findReadable: jest.fn().mockResolvedValue({
      equipment: { id: 'eq', name: 'Projecteur', steps: [{ id: 's1', title: 'Allumer' }] },
    }),
  };
  const storage = {
    upload: jest.fn().mockResolvedValue(undefined),
    delete: jest.fn().mockResolvedValue(undefined),
    getFileUrl: jest.fn((key: string) => Promise.resolve(`https://files.test/${key}`)),
  };
  const service = new InterventionsService(
    repository as unknown as Repository<EquipmentIntervention>,
    equipments as unknown as EquipmentsService,
    storage as unknown as StorageService,
  );
  return { service, repository, equipments, storage };
}

describe('InterventionsService', () => {
  it('starts an intervention, or resumes the open one', async () => {
    const fresh = setup(null);
    await expect(fresh.service.start('eq', owner)).resolves.toMatchObject({
      id: 'new', equipmentName: 'Projecteur',
    });
    const open = setup();
    await expect(open.service.start('eq', owner)).resolves.toMatchObject({ id: 'i1' });
    expect(open.repository.save).not.toHaveBeenCalled();
  });

  it('confirms a step only once and keeps its title', async () => {
    const { service } = setup();
    const result = await service.confirmStep('i1', 's1', owner);
    expect(result.confirmedSteps).toMatchObject([{ stepId: 's1', title: 'Allumer' }]);
    const again = setup({ confirmedSteps: [{ stepId: 's1', title: 'Allumer', confirmedAt: 'x' }] });
    expect((await again.service.confirmStep('i1', 's1', owner)).confirmedSteps).toHaveLength(1);
    await expect(service.confirmStep('i1', 'unknown', owner)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('stores a photo without exposing its storage key', async () => {
    const { service, storage } = setup();
    const result = await service.addPhoto('i1', jpeg, 's1', owner);
    expect(storage.upload).toHaveBeenCalledWith(expect.any(String), jpeg.buffer, 'image/jpeg');
    expect(result.photos[0]).toMatchObject({ stepId: 's1', url: expect.stringContaining('https://') });
    expect(result.photos[0]).not.toHaveProperty('storageKey');
  });

  it('refuses a file that is not a photo', async () => {
    const { service, storage } = setup();
    await expect(service.addPhoto('i1', photo([1, 2, 3]), undefined, owner)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('removes the uploaded file when the photo cannot be saved', async () => {
    const full = Array.from({ length: 10 }, (_, i) => ({
      id: String(i), storageKey: 'k', stepId: null, takenAt: 'x',
    }));
    const { service, storage } = setup({ photos: full });
    await expect(service.addPhoto('i1', jpeg, undefined, owner)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(storage.delete).toHaveBeenCalled();
  });

  it('does not change a completed intervention', async () => {
    const { service, storage } = setup({ completedAt: new Date() });
    await expect(service.complete('i1', 'x', owner)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.addPhoto('i1', jpeg, undefined, owner)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('keeps an intervention private, except from managers', async () => {
    const { service, equipments } = setup();
    await expect(service.findOne('i1', user('other'))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.complete('i1', undefined, user('other', ['spaces.write']))).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.findOne('i1', user('boss', ['spaces.write']))).resolves.toMatchObject({ id: 'i1' });
    equipments.findReadable.mockRejectedValue(new NotFoundException());
    await expect(service.findOne('i1', user('boss', ['spaces.write']))).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lists everyone only for managers of the equipment', async () => {
    const { service, repository } = setup();
    const query = { equipmentId: 'eq', page: 1, limit: 20 };
    await service.findAll(query, owner);
    expect(repository.findAndCount.mock.lastCall?.[0].where).toEqual({ equipmentId: 'eq', userId: 'owner' });
    await service.findAll(query, user('boss', ['spaces.write']));
    expect(repository.findAndCount.mock.lastCall?.[0].where).toEqual({ equipmentId: 'eq' });
    await service.findAll({ page: 1, limit: 20 }, user('boss', ['spaces.write']));
    expect(repository.findAndCount.mock.lastCall?.[0].where).toEqual({ userId: 'boss' });
  });
});
