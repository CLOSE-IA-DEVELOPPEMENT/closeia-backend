import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { RagService } from '../../rag/rag.service';
import { ArService } from './ar.service';
import type { ArPlace } from './entities/ar-place.entity';

const actor = (schoolId: string | null) => ({ id: 'u', schoolId }) as AuthenticatedUser;

function setup(place: Partial<ArPlace> | null) {
  const places = { findOneBy: jest.fn().mockResolvedValue(place), delete: jest.fn() };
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

  it('never touches a place when the account has no school', async () => {
    const { service, places } = setup({ id: 'p', code: 'SALLE-12' });
    await expect(service.removePlace('p', actor(null))).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.placeQr('p', actor(null))).rejects.toBeInstanceOf(NotFoundException);
    expect(places.delete).not.toHaveBeenCalled();
  });
});
