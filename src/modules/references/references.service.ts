import { Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { SpacesService } from '../spaces/spaces.service';

@Injectable()
export class ReferencesService {
  constructor(private readonly spaces: SpacesService) {}

  async findOne(id: string, actor: AuthenticatedUser) {
    const match = /^([0-9a-f-]{36})~([1-9]\d*)~(\d+)~(\d+)$/i.exec(id);
    if (!match) throw new NotFoundException('Référence introuvable.');
    const [, sourceKey, versionText, chunkId, pageText] = match;
    const source = await this.spaces.findReadableSourceByKey(
      sourceKey,
      Number(versionText),
      actor,
    );
    return {
      id,
      marker: 0,
      documentId: source.id,
      spaceId: source.spaceId,
      documentName: source.title,
      version: String(source.version),
      kind: source.mimeType.startsWith('image/') ? 'image' : 'pdf',
      page: Number(pageText) || null,
      excerpt: '',
      chunkId,
    };
  }
}
