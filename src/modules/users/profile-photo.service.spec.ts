import { BadRequestException, NotFoundException } from '@nestjs/common';
import { publicPhotoUrl } from './profile-photo';
import { ProfilePhotoService } from './profile-photo.service';

const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
const file = (buffer: Buffer) => ({ buffer }) as Express.Multer.File;

describe('ProfilePhotoService', () => {
  const users = { findOneBy: jest.fn(), update: jest.fn(), existsBy: jest.fn() };
  const storage = { upload: jest.fn(), delete: jest.fn(), download: jest.fn() };
  const service = new ProfilePhotoService(users as never, storage as never);

  beforeEach(() => jest.resetAllMocks());

  it('stores the new photo, then deletes the previous one', async () => {
    users.findOneBy.mockResolvedValue({ avatarUrl: '/api/auth/photos/old' });
    await service.replace('user-1', file(PNG));

    const key = (storage.upload.mock.calls as [string, Buffer, string][])[0][0];
    expect(storage.upload).toHaveBeenCalledWith(key, PNG, 'image/png');
    expect(users.update).toHaveBeenCalledWith(
      { id: 'user-1' },
      { avatarUrl: key.replace('profile-photos/', '/api/auth/photos/') },
    );
    expect(storage.delete).toHaveBeenCalledWith('profile-photos/old');
  });

  it('refuses a file that is not really an image', async () => {
    await expect(service.replace('user-1', file(Buffer.from('<svg/>')))).rejects.toThrow(
      BadRequestException,
    );
    expect(storage.upload).not.toHaveBeenCalled();
  });

  it('does not touch a Google photo when removing', async () => {
    users.findOneBy.mockResolvedValue({ avatarUrl: 'https://lh3.googleusercontent.com/a' });
    await service.remove('user-1');
    expect(users.update).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('no longer serves a photo that was replaced', async () => {
    users.existsBy.mockResolvedValue(false);
    await expect(service.read('old')).rejects.toThrow(NotFoundException);
  });

  it('gives a full address to uploaded photos only', () => {
    const before = process.env.FRONTEND_URL;
    process.env.FRONTEND_URL = 'https://closeia.example';
    expect(publicPhotoUrl('/api/auth/photos/a')).toBe('https://closeia.example/api/auth/photos/a');
    expect(publicPhotoUrl('https://lh3.googleusercontent.com/a')).toBe(
      'https://lh3.googleusercontent.com/a',
    );
    if (before === undefined) delete process.env.FRONTEND_URL;
    else process.env.FRONTEND_URL = before;
  });
});
