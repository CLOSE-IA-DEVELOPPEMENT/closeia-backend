import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { RagService } from '../../rag/rag.service';
import { ArService } from './ar.service';
import type { ArPlace } from './entities/ar-place.entity';

const actor = (schoolId: string | null) => ({ id: 'u', schoolId }) as AuthenticatedUser;

function setup(place: Partial<ArPlace> | null) {
  const places = { findOneBy: jest.fn().mockResolvedValue(place), delete: jest.fn(), save: jest.fn() };
  return {
    places,
    service: new ArService(places as unknown as Repository<ArPlace>, {} as RagService),
  };
}

describe('ArService places', () => {
  it('draws the QR code of a place of the same school', async () => {
    const { service, places } = setup({ id: 'p', code: 'SALLE-12' });
    await expect(service.placeQr('p', actor('school'))).resolves.toContain('<svg');
    expect(places.findOneBy).toHaveBeenCalledWith({ id: 'p', schoolId: 'school' });
  });

  it('moves a place without changing anything else', async () => {
    const place = { id: 'p', code: 'SALLE-12', name: 'Salle 12', x: 1, y: 2, floor: 1, width: 8, depth: 6 };
    const { service, places } = setup(place as ArPlace);
    await service.updatePlace('p', { x: -4, y: 0 }, actor('school'));
    expect(places.save).toHaveBeenCalledWith({ ...place, x: -4, y: 0 });
  });

  it('needs both sides to draw a room', async () => {
    const { service, places } = setup({ id: 'p', width: 8, depth: 6 });
    await service.updatePlace('p', { width: 9, depth: null }, actor('school'));
    expect(places.save).toHaveBeenCalledWith(expect.objectContaining({ width: null, depth: null }));
  });

  it('never touches a place when the account has no school', async () => {
    const { service, places } = setup({ id: 'p', code: 'SALLE-12' });
    await expect(service.removePlace('p', actor(null))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.placeQr('p', actor(null))).rejects.toBeInstanceOf(NotFoundException);
    expect(places.delete).not.toHaveBeenCalled();
  });
});
