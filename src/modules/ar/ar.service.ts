import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RagService, type ScanAnalysis } from '../../rag/rag.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { ArPlace } from './entities/ar-place.entity';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

@Injectable()
export class ArService {
  constructor(
    @InjectRepository(ArPlace) private readonly places: Repository<ArPlace>,
    private readonly rag: RagService,
  ) {}

  // Photo d'un document ou d'une affiche : texte lu, résumé, dates et zones à surligner.
  async analyze(
    file: Express.Multer.File | undefined,
    options: { question?: string; language?: string },
  ): Promise<ScanAnalysis> {
    if (!file) throw new BadRequestException('Aucune image reçue.');
    if (!IMAGE_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Format non accepté. JPEG, PNG ou WEBP attendu.');
    }
    if (file.size > MAX_IMAGE_BYTES) throw new BadRequestException('Image trop lourde (10 Mo maximum).');
    return this.rag.analyzeScan(file, options);
  }

  listPlaces(actor: AuthenticatedUser) {
    if (!actor.schoolId) return Promise.resolve([] as ArPlace[]);
    return this.places.find({ where: { schoolId: actor.schoolId }, order: { floor: 'ASC', name: 'ASC' } });
  }

  async createPlace(dto: CreatePlaceDto, actor: AuthenticatedUser): Promise<ArPlace> {
    if (!actor.schoolId) throw new BadRequestException('Aucun établissement associé à ce compte.');
    const existing = await this.places.findOneBy({ schoolId: actor.schoolId, code: dto.code });
    if (existing) throw new ConflictException('Ce code existe déjà dans votre établissement.');
    return this.places.save(
      this.places.create({
        schoolId: actor.schoolId,
        code: dto.code,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? '',
        x: dto.x,
        y: dto.y,
        floor: dto.floor ?? 0,
      }),
    );
  }

  async removePlace(id: string, actor: AuthenticatedUser): Promise<void> {
    const place = await this.places.findOneBy({ id, schoolId: actor.schoolId ?? undefined });
    if (!place) throw new NotFoundException('Lieu introuvable.');
    await this.places.delete({ id });
  }
}
