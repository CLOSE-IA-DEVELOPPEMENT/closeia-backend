import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { toString as qrToString } from 'qrcode';
import { IsNull, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import type { DocumentSource } from '../spaces/entities/document-source.entity';
import { SpacesService } from '../spaces/spaces.service';
import type {
  CreateEquipmentDto,
  EquipmentStepDto,
  UpdateEquipmentDto,
} from './dto/equipment.dto';
import { Equipment, type EquipmentStep } from './entities/equipment.entity';

/** Contenu des QR codes ; l'application mobile reconnaît ce préfixe. */
export const QR_PREFIX = 'closeia:equipment:';

const NOT_FOUND = 'Équipement introuvable.';

@Injectable()
export class EquipmentsService {
  constructor(
    @InjectRepository(Equipment) private readonly equipments: Repository<Equipment>,
    private readonly spaces: SpacesService,
  ) {}

  async findInSpace(spaceId: string, actor: AuthenticatedUser) {
    const sources = await this.spaces.sourcesInSpace(spaceId, actor);
    const equipments = await this.equipments.find({
      where: { spaceId, deletedAt: IsNull() },
      order: { name: 'ASC' },
    });
    return equipments
      .filter((equipment) => this.canSee(equipment, sources, actor))
      .map((equipment) => this.toView(equipment, sources));
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const { equipment, sources } = await this.findReadable(id, actor);
    return this.toView(equipment, sources);
  }

  /** La fiche, avec les seuls documents de l'espace que cet utilisateur peut lire. */
  async findReadable(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<{ equipment: Equipment; sources: DocumentSource[] }> {
    const equipment = await this.equipments.findOne({ where: { id, deletedAt: IsNull() } });
    if (!equipment) throw new NotFoundException(NOT_FOUND);
    let sources: DocumentSource[];
    try {
      sources = await this.spaces.sourcesInSpace(equipment.spaceId, actor);
    } catch (error) {
      // Ne pas révéler qu'une fiche existe dans un espace interdit.
      if (error instanceof NotFoundException) throw new NotFoundException(NOT_FOUND);
      throw error;
    }
    if (!this.canSee(equipment, sources, actor)) throw new NotFoundException(NOT_FOUND);
    return { equipment, sources };
  }

  async create(spaceId: string, dto: CreateEquipmentDto, actor: AuthenticatedUser) {
    const sources = await this.spaces.sourcesInSpace(spaceId, actor);
    const sourceKeys = dto.sourceKeys ?? [];
    this.assertInSpace(sourceKeys, sources);
    const equipment = await this.equipments.save(
      this.equipments.create({
        spaceId,
        name: dto.name,
        description: dto.description || null,
        location: dto.location || null,
        sourceKeys,
        steps: this.buildSteps(dto.steps ?? [], sourceKeys),
        createdBy: actor.id,
      }),
    );
    return this.toView(equipment, sources);
  }

  async update(id: string, dto: UpdateEquipmentDto, actor: AuthenticatedUser) {
    const { equipment, sources } = await this.findReadable(id, actor);
    if (dto.name != null) equipment.name = dto.name;
    if (dto.description !== undefined) equipment.description = dto.description || null;
    if (dto.location !== undefined) equipment.location = dto.location || null;
    if (dto.sourceKeys != null) {
      // Un document supprimé depuis peut rester lié ; seuls les ajouts sont contrôlés.
      const known = new Set(equipment.sourceKeys);
      this.assertInSpace(
        dto.sourceKeys.filter((key) => !known.has(key)),
        sources,
      );
      equipment.sourceKeys = dto.sourceKeys;
    }
    if (dto.steps != null || dto.sourceKeys != null) {
      equipment.steps = this.buildSteps(
        dto.steps ?? equipment.steps,
        equipment.sourceKeys,
        equipment.steps,
      );
    }
    return this.toView(await this.equipments.save(equipment), sources);
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    const { equipment } = await this.findReadable(id, actor);
    await this.equipments.update({ id: equipment.id }, { deletedAt: new Date() });
  }

  /** QR code à imprimer et à coller sur l'objet. */
  async qrCode(id: string, actor: AuthenticatedUser): Promise<string> {
    const { equipment } = await this.findReadable(id, actor);
    return qrToString(QR_PREFIX + equipment.id, {
      type: 'svg',
      errorCorrectionLevel: 'M',
      margin: 4,
      width: 512,
    });
  }

  /** Une fiche liée seulement à des documents interdits est cachée : ses étapes en viennent. */
  private canSee(
    equipment: Equipment,
    readable: DocumentSource[],
    actor: AuthenticatedUser,
  ): boolean {
    return (
      equipment.sourceKeys.length === 0 ||
      actor.permissions.includes('spaces.write') ||
      readable.some((source) => equipment.sourceKeys.includes(source.sourceKey))
    );
  }

  private assertInSpace(sourceKeys: string[], sources: DocumentSource[]): void {
    const available = new Set(sources.map((source) => source.sourceKey));
    if (sourceKeys.some((key) => !available.has(key))) {
      throw new BadRequestException(
        'Chaque document lié doit appartenir à l’espace de l’équipement.',
      );
    }
  }

  private buildSteps(
    steps: (EquipmentStepDto | EquipmentStep)[],
    sourceKeys: string[],
    existing: EquipmentStep[] = [],
  ): EquipmentStep[] {
    const knownIds = new Set(existing.map((step) => step.id));
    return steps.map((step) => {
      if (step.sourceKey && !sourceKeys.includes(step.sourceKey)) {
        throw new BadRequestException(
          `La preuve de l’étape « ${step.title} » doit être un document lié à l’équipement.`,
        );
      }
      // delete : un même identifiant envoyé deux fois ne sert qu'une fois.
      const keepsId = step.id !== undefined && knownIds.delete(step.id);
      return {
        id: keepsId ? step.id! : randomUUID(),
        title: step.title,
        instruction: step.instruction,
        warning: step.warning || null,
        sourceKey: step.sourceKey ?? null,
        page: step.sourceKey ? (step.page ?? null) : null,
      };
    });
  }

  private toView(equipment: Equipment, readable: DocumentSource[]) {
    const documents = new Map(
      readable
        .filter((source) => equipment.sourceKeys.includes(source.sourceKey))
        .map((source) => [
          source.sourceKey,
          {
            id: source.id,
            sourceKey: source.sourceKey,
            title: source.title,
            version: source.version,
            mimeType: source.mimeType,
          },
        ]),
    );
    return {
      id: equipment.id,
      spaceId: equipment.spaceId,
      name: equipment.name,
      description: equipment.description,
      location: equipment.location,
      qrPayload: QR_PREFIX + equipment.id,
      documents: [...documents.values()],
      steps: equipment.steps.map(({ sourceKey, page, ...step }) => {
        const document = sourceKey ? documents.get(sourceKey) : undefined;
        return { ...step, proof: document ? { ...document, page } : null };
      }),
      createdAt: equipment.createdAt,
      updatedAt: equipment.updatedAt,
    };
  }
}
