import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StorageService } from '../../storage/storage.service';
import { User } from './entities/user.entity';
import { photoPath, uploadedPhotoId } from './profile-photo';

const storageKey = (photoId: string): string => `profile-photos/${photoId}`;

/** Le type est lu dans le contenu, pas dans ce que déclare le navigateur. */
function imageType(bytes: Buffer): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  const isWebp =
    bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP';
  return isWebp ? 'image/webp' : null;
}

@Injectable()
export class ProfilePhotoService {
  private readonly logger = new Logger(ProfilePhotoService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly storage: StorageService,
  ) {}

  async replace(userId: string, file: Express.Multer.File | undefined): Promise<void> {
    if (!file) throw new BadRequestException('Aucune photo reçue.');
    const type = imageType(file.buffer);
    if (!type) {
      throw new BadRequestException('Format non accepté. Utilisez une photo JPEG, PNG ou WEBP.');
    }
    const previous = await this.currentPhoto(userId);
    const photoId = randomUUID();
    await this.storage.upload(storageKey(photoId), file.buffer, type);
    try {
      await this.users.update({ id: userId }, { avatarUrl: photoPath(photoId) });
    } catch (error) {
      await this.discard(photoPath(photoId));
      throw error;
    }
    await this.discard(previous);
  }

  /** Retire la photo importée. Celle de Google reviendra à la prochaine connexion Google. */
  async remove(userId: string): Promise<void> {
    const current = await this.currentPhoto(userId);
    if (!uploadedPhotoId(current)) return;
    await this.users.update({ id: userId }, { avatarUrl: null });
    await this.discard(current);
  }

  async read(photoId: string): Promise<{ content: Buffer; type: string }> {
    // Une photo remplacée ou retirée ne doit plus être visible.
    if (!(await this.users.existsBy({ avatarUrl: photoPath(photoId) }))) {
      throw new NotFoundException('Photo introuvable.');
    }
    const content = await this.storage.download(storageKey(photoId));
    return { content, type: imageType(content) ?? 'application/octet-stream' };
  }

  /** Efface le fichier d'une photo importée. Un échec laisse seulement un fichier inutilisé. */
  async discard(avatarUrl: string | null | undefined): Promise<void> {
    const photoId = uploadedPhotoId(avatarUrl);
    if (!photoId) return;
    try {
      await this.storage.delete(storageKey(photoId));
    } catch (error) {
      this.logger.warn(
        `Photo ${photoId} non effacée : ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async currentPhoto(userId: string): Promise<string | null> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Compte introuvable.');
    return user.avatarUrl;
  }
}
