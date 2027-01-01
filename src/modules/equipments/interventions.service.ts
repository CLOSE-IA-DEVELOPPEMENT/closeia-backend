import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { StorageService } from '../../storage/storage.service';
import type { QueryInterventionsDto } from './dto/intervention.dto';
import { EquipmentIntervention } from './entities/equipment-intervention.entity';
import { EquipmentsService } from './equipments.service';

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_PHOTOS = 10;
const NOT_FOUND = 'Intervention introuvable.';

@Injectable()
export class InterventionsService {
  constructor(
    @InjectRepository(EquipmentIntervention)
    private readonly interventions: Repository<EquipmentIntervention>,
    private readonly equipments: EquipmentsService,
    private readonly storage: StorageService,
  ) {}

  /** Scanner deux fois le même objet reprend l'intervention en cours. */
  async start(equipmentId: string, actor: AuthenticatedUser) {
    const { equipment } = await this.equipments.findReadable(equipmentId, actor);
    const current = await this.interventions.findOne({
      where: { equipmentId, userId: actor.id, completedAt: IsNull() },
      order: { startedAt: 'DESC' },
    });
    return this.toView(
      current ??
        (await this.interventions.save(
          this.interventions.create({
            equipmentId,
            equipmentName: equipment.name,
            userId: actor.id,
            confirmedSteps: [],
            photos: [],
            note: null,
            completedAt: null,
          }),
        )),
    );
  }

  async findAll(query: QueryInterventionsDto, actor: AuthenticatedUser) {
    const { page, limit, equipmentId } = query;
    const everyone = !!equipmentId && actor.permissions.includes('spaces.write');
    if (everyone) await this.equipments.findReadable(equipmentId, actor);
    const [items, total] = await this.interventions.findAndCount({
      where: {
        ...(equipmentId ? { equipmentId } : {}),
        ...(everyone ? {} : { userId: actor.id }),
      },
      relations: { user: true },
      order: { startedAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      items: await Promise.all(items.map((item) => this.toView(item))),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const intervention = await this.interventions.findOne({
      where: { id },
      relations: { user: true },
    });
    if (!intervention) throw new NotFoundException(NOT_FOUND);
    if (intervention.userId !== actor.id) {
      if (!actor.permissions.includes('spaces.write')) throw new NotFoundException(NOT_FOUND);
      await this.equipments.findReadable(intervention.equipmentId, actor);
    }
    return this.toView(intervention);
  }

  async confirmStep(id: string, stepId: string, actor: AuthenticatedUser) {
    const title = await this.stepTitle(id, stepId, actor);
    return this.change(id, actor, (intervention) => {
      if (intervention.confirmedSteps.some((step) => step.stepId === stepId)) return;
      intervention.confirmedSteps = [
        ...intervention.confirmedSteps,
        { stepId, title, confirmedAt: new Date().toISOString() },
      ];
    });
  }

  async addPhoto(
    id: string,
    file: Express.Multer.File | undefined,
    stepId: string | undefined,
    actor: AuthenticatedUser,
  ) {
    const type = this.imageType(file);
    if (stepId) await this.stepTitle(id, stepId, actor);
    else await this.findOpen(id, actor);
    const photo = {
      id: randomUUID(),
      storageKey: `interventions/${id}/${randomUUID()}`,
      stepId: stepId ?? null,
      takenAt: new Date().toISOString(),
    };
    await this.storage.upload(photo.storageKey, file!.buffer, type);
    try {
      return await this.change(id, actor, (intervention) => {
        if (intervention.photos.length >= MAX_PHOTOS) {
          throw new BadRequestException(`Une intervention accepte ${MAX_PHOTOS} photos au maximum.`);
        }
        intervention.photos = [...intervention.photos, photo];
      });
    } catch (error) {
      await this.storage.delete(photo.storageKey).catch(() => undefined);
      throw error;
    }
  }

  complete(id: string, note: string | undefined, actor: AuthenticatedUser) {
    return this.change(id, actor, (intervention) => {
      intervention.note = note?.trim() || null;
      intervention.completedAt = new Date();
    });
  }

  private async stepTitle(id: string, stepId: string, actor: AuthenticatedUser): Promise<string> {
    const { equipmentId } = await this.findOpen(id, actor);
    const { equipment } = await this.equipments.findReadable(equipmentId, actor);
    const step = equipment.steps.find((item) => item.id === stepId);
    if (!step) throw new NotFoundException('Étape introuvable.');
    return step.title;
  }

  private async findOpen(id: string, actor: AuthenticatedUser): Promise<EquipmentIntervention> {
    return this.assertOpen(
      await this.interventions.findOne({ where: { id, userId: actor.id } }),
    );
  }

  private assertOpen(intervention: EquipmentIntervention | null): EquipmentIntervention {
    if (!intervention) throw new NotFoundException(NOT_FOUND);
    if (intervention.completedAt) {
      throw new ConflictException('Cette intervention est terminée et ne peut plus être modifiée.');
    }
    return intervention;
  }

  /** Verrouille la ligne : deux envois simultanés ne doivent pas s'écraser. */
  private async change(
    id: string,
    actor: AuthenticatedUser,
    apply: (intervention: EquipmentIntervention) => void,
  ) {
    const saved = await this.interventions.manager.transaction(async (manager) => {
      const intervention = this.assertOpen(
        await manager.findOne(EquipmentIntervention, {
          where: { id, userId: actor.id },
          lock: { mode: 'pessimistic_write' },
        }),
      );
      apply(intervention);
      return manager.save(EquipmentIntervention, intervention);
    });
    return this.toView(saved);
  }

  /** Le type est lu dans le contenu, pas dans ce que déclare le téléphone. */
  private imageType(file: Express.Multer.File | undefined): string {
    if (!file) throw new BadRequestException('Une photo est requise.');
    const bytes = file.buffer;
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
      return 'image/png';
    }
    throw new BadRequestException('Format non accepté. Utilisez une photo JPEG ou PNG.');
  }

  private async toView(intervention: EquipmentIntervention) {
    const { user } = intervention;
    return {
      id: intervention.id,
      equipmentId: intervention.equipmentId,
      equipmentName: intervention.equipmentName,
      user: user
        ? { id: user.id, fullName: `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || null }
        : null,
      confirmedSteps: intervention.confirmedSteps,
      photos: await Promise.all(
        intervention.photos.map(async ({ storageKey, ...photo }) => ({
          ...photo,
          url: await this.storage.getFileUrl(storageKey),
        })),
      ),
      note: intervention.note,
      startedAt: intervention.startedAt,
      completedAt: intervention.completedAt,
    };
  }
}
