import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Brackets,
  DataSource,
  In,
  IsNull,
  QueryFailedError,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentGroup } from '../groups/entities/document-group.entity';
import { DocumentScope, RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { StorageService } from '../../storage/storage.service';
import { CreateSpaceDto } from './dto/create-space.dto';
import { SourceMetadataDto } from './dto/source-metadata.dto';
import { UpdateSpaceDto } from './dto/update-space.dto';
import {
  DocumentSource,
  SourceStatus,
} from './entities/document-source.entity';
import { DocumentSpace, SpacePrivacy } from './entities/document-space.entity';
import { RagService } from '../../rag/rag.service';
import { NotificationsService } from '../notifications/notifications.service';

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
]);

@Injectable()
export class SpacesService {
  private readonly logger = new Logger(SpacesService.name);

  constructor(
    @InjectRepository(DocumentSpace)
    private readonly spaces: Repository<DocumentSpace>,
    @InjectRepository(DocumentSource)
    private readonly sources: Repository<DocumentSource>,
    @InjectRepository(DocumentGroup)
    private readonly groups: Repository<DocumentGroup>,
    @InjectRepository(School) private readonly schools: Repository<School>,
    private readonly storage: StorageService,
    private readonly dataSource: DataSource,
    private readonly rag: RagService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  // Prévient la personne qui a envoyé le document que son traitement est terminé (ou a échoué).
  private async notifyIndexed(userId: string, title: string, indexed: boolean): Promise<void> {
    try {
      await this.notifications?.createForUser(userId, {
        kind: indexed ? 'success' : 'danger',
        category: 'document',
        push: true,
        title: indexed ? 'Document prêt' : 'Échec du traitement',
        message: indexed
          ? `« ${title} » est prêt : vous pouvez poser vos questions dessus.`
          : `« ${title} » n’a pas pu être traité. Réessayez ou importez une version plus lisible.`,
      });
    } catch (error) {
      this.logger.warn(`Notification de traitement non créée : ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async listSchools(actor: AuthenticatedUser) {
    if (actor.roles.includes(RoleCode.PlatformAdmin)) {
      return this.schools.find({
        where: { isActive: true },
        select: { id: true, name: true, code: true },
        order: { name: 'ASC' },
      });
    }
    if (!actor.schoolId)
      throw new ForbiddenException(
        'Aucun établissement associé à votre compte.',
      );
    const school = await this.schools.findOne({
      where: { id: actor.schoolId, isActive: true },
      select: { id: true, name: true, code: true },
    });
    return school ? [school] : [];
  }

  async findAll(actor: AuthenticatedUser) {
    const query = this.spaces
      .createQueryBuilder('space')
      .innerJoinAndSelect('space.school', 'school')
      .where('space.deletedAt IS NULL')
      .orderBy('space.updatedAt', 'DESC');
    if (!actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (!actor.schoolId)
        throw new ForbiddenException(
          'Aucun établissement associé à votre compte.',
        );
      query.andWhere('space.schoolId = :schoolId', {
        schoolId: actor.schoolId,
      });
    }
    if (!this.canManageSpaces(actor)) {
      if (!actor.schoolId)
        throw new ForbiddenException(
          'Aucun établissement associé à votre compte.',
        );
      const groupIds = await this.memberGroupIds(actor);
      const scopes = new Set(actor.documentScopes ?? []);
      const hasSchoolScope = scopes.has(DocumentScope.School);
      const hasAssignedScope = scopes.has(DocumentScope.AssignedSpaces);
      const hasOwnDocumentsScope = scopes.has(DocumentScope.OwnDocuments);
      const hasVisibilityRule =
        hasSchoolScope ||
        hasOwnDocumentsScope ||
        (hasAssignedScope && groupIds.length > 0);
      if (!hasVisibilityRule) {
        query.andWhere('1 = 0');
      } else {
        query.andWhere(
          new Brackets((visibility) => {
            let hasPreviousRule = false;
            const addVisibilityRule = (
              expression: string,
              parameters: Record<string, string | string[]>,
            ) => {
              if (hasPreviousRule) visibility.orWhere(expression, parameters);
              else visibility.where(expression, parameters);
              hasPreviousRule = true;
            };
            if (hasSchoolScope) {
              addVisibilityRule('space.privacy = :schoolPrivacy', {
                schoolPrivacy: SpacePrivacy.SCHOOL,
              });
            }
            if (hasOwnDocumentsScope) {
              addVisibilityRule(
                '(space.privacy = :privatePrivacy AND space.createdBy = :actorId)',
                {
                  privatePrivacy: SpacePrivacy.PRIVATE,
                  actorId: actor.id,
                },
              );
            }
            if (hasAssignedScope && groupIds.length) {
              addVisibilityRule(
                `EXISTS (
              SELECT 1
              FROM "document_sources" source
              INNER JOIN "document_source_groups" source_group
                ON source_group."sourceId" = source.id
              WHERE source."spaceId" = space.id
                AND source."isCurrent" = true
                AND source."deletedAt" IS NULL
                AND source_group."groupId" IN (:...groupIds)
                AND space."privacy" = :groupPrivacy
            )`,
                { groupPrivacy: SpacePrivacy.GROUPS, groupIds },
              );
            }
          }),
        );
      }
    }
    return this.withDocumentCounts(await query.getMany(), actor);
  }

  /**
   * Ajoute à chaque espace le nombre de documents que CET utilisateur peut lire
   * (documentCount) et ceux encore en cours de traitement (processingCount).
   */
  private async withDocumentCounts(
    spaces: DocumentSpace[],
    actor: AuthenticatedUser,
  ) {
    if (!spaces.length) return [];
    const sources = await this.sources.find({
      where: {
        spaceId: In(spaces.map((space) => space.id)),
        isCurrent: true,
        deletedAt: IsNull(),
      },
      relations: { groups: true },
    });
    const manager = this.canManageSpaces(actor);
    const groupIds = manager
      ? new Set<string>()
      : new Set(await this.memberGroupIds(actor));
    return spaces.map((space) => {
      const readable = sources.filter(
        (source) =>
          source.spaceId === space.id &&
          (manager || this.canReadSource(source, space, actor, groupIds)),
      );
      return {
        ...space,
        documentCount: readable.length,
        processingCount: readable.filter(
          (source) =>
            source.status === SourceStatus.PENDING ||
            source.status === SourceStatus.PROCESSING,
        ).length,
      };
    });
  }

  async create(dto: CreateSpaceDto, actor: AuthenticatedUser) {
    const schoolId = this.resolveSchoolId(dto.schoolId, actor, true);
    const school = await this.schools.findOneBy({ id: schoolId });
    if (!school?.isActive)
      throw new BadRequestException('Établissement introuvable ou désactivé.');
    const space = this.spaces.create({
      schoolId,
      name: dto.name.trim(),
      description: dto.description?.trim() || null,
      language: dto.language?.trim().toLowerCase() || 'fr',
      privacy: dto.privacy ?? SpacePrivacy.PRIVATE,
      createdBy: actor.id,
    });
    try {
      return await this.spaces.save(space);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'Un espace porte déjà ce nom dans cet établissement.',
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateSpaceDto, actor: AuthenticatedUser) {
    const space = await this.findScoped(id, actor);
    if (dto.schoolId && dto.schoolId !== space.schoolId) {
      throw new BadRequestException(
        'Un espace ne peut pas être déplacé vers un autre établissement.',
      );
    }
    if (dto.privacy === SpacePrivacy.GROUPS) {
      const hasUnassignedSources = await this.sources
        .createQueryBuilder('source')
        .leftJoin('source.groups', 'group', 'group.isActive = true')
        .where('source.spaceId = :spaceId', { spaceId: id })
        .andWhere('source.isCurrent = true')
        .andWhere('source.deletedAt IS NULL')
        .andWhere('group.id IS NULL')
        .getExists();
      if (hasUnassignedSources) {
        throw new BadRequestException(
          'Attribuez chaque source active à au moins un groupe avant de limiter l’espace aux groupes.',
        );
      }
    }
    if (dto.name !== undefined) space.name = dto.name.trim();
    if (dto.description !== undefined)
      space.description = dto.description?.trim() || null;
    if (dto.language !== undefined)
      space.language = dto.language.trim().toLowerCase();
    if (dto.privacy !== undefined) space.privacy = dto.privacy;
    try {
      return await this.spaces.save(space);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException(
          'Un espace porte déjà ce nom dans cet établissement.',
        );
      }
      throw error;
    }
  }

  async remove(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.findScoped(id, actor);
    const now = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(DocumentSpace)
        .update({ id }, { deletedAt: now });
      await manager
        .getRepository(DocumentSource)
        .update(
          { spaceId: id, deletedAt: IsNull() },
          { deletedAt: now, isCurrent: false },
        );
    });
  }

  async sourcesInSpace(spaceId: string, actor: AuthenticatedUser) {
    const space = await this.findReadableSpace(spaceId, actor);
    const sources = await this.sources.find({
      where: { spaceId, isCurrent: true, deletedAt: IsNull() },
      relations: { groups: true },
      order: { updatedAt: 'DESC' },
    });
    if (this.canManageSpaces(actor)) return sources;
    const groupIds = new Set(await this.memberGroupIds(actor));
    return sources.filter((source) =>
      this.canReadSource(source, space, actor, groupIds),
    );
  }

  async readableChatSources(spaceId: string | null, actor: AuthenticatedUser) {
    const visibleSpaces = await this.findAll(actor);
    const selectedSpaces = spaceId
      ? visibleSpaces.filter((space) => space.id === spaceId)
      : visibleSpaces;
    if (spaceId && selectedSpaces.length === 0) {
      throw new NotFoundException('Espace introuvable.');
    }
    const accessible = await Promise.all(
      selectedSpaces.map(async (space) => ({
        space,
        sources: (await this.sourcesInSpace(space.id, actor)).filter(
          (source) => source.status === SourceStatus.AVAILABLE,
        ),
      })),
    );
    return accessible;
  }

  async findReadableSourceByKey(
    sourceKey: string,
    version: number,
    actor: AuthenticatedUser,
  ): Promise<DocumentSource> {
    const source = await this.sources.findOne({
      where: { sourceKey, version, deletedAt: IsNull() },
      relations: { space: true, groups: true },
    });
    if (!source) throw new NotFoundException('Source introuvable.');
    const space = await this.findReadableSpace(source.spaceId, actor);
    if (
      !this.canManageSpaces(actor) &&
      !this.canReadSource(
        source,
        space,
        actor,
        new Set(await this.memberGroupIds(actor)),
      )
    ) {
      throw new NotFoundException('Source introuvable.');
    }
    return source;
  }

  async sourceVersions(
    spaceId: string,
    sourceId: string,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findReadableSpace(spaceId, actor);
    const requested = await this.sources.findOne({
      where: { id: sourceId, spaceId, deletedAt: IsNull() },
    });
    if (!requested) throw new NotFoundException('Source introuvable.');
    const versions = await this.sources.find({
      where: { sourceKey: requested.sourceKey, spaceId, deletedAt: IsNull() },
      relations: { groups: true },
      order: { version: 'DESC' },
    });
    if (this.canManageSpaces(actor)) return versions;
    const groupIds = new Set(await this.memberGroupIds(actor));
    return versions.filter((source) =>
      this.canReadSource(source, space, actor, groupIds),
    );
  }

  async upload(
    spaceId: string,
    file: Express.Multer.File | undefined,
    dto: SourceMetadataDto,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findScoped(spaceId, actor);
    this.validateFile(file);
    const groupEntities = await this.resolveGroups(
      dto.groupIds ?? [],
      space.schoolId,
    );
    if (space.privacy === SpacePrivacy.GROUPS && !groupEntities.length) {
      throw new BadRequestException(
        'Un espace réservé aux groupes exige au moins un groupe par source.',
      );
    }
    const sourceKey = randomUUID();
    const storageKey = `document-sources/${spaceId}/${sourceKey}/v1`;
    await this.storage.upload(storageKey, file.buffer, file.mimetype);
    try {
      const source = this.sources.create({
        sourceKey,
        version: 1,
        isCurrent: true,
        spaceId,
        title: dto.title?.trim() || this.fileTitle(file.originalname),
        author: dto.author?.trim() || null,
        documentDate: dto.documentDate ?? null,
        tags: this.normalizeTags(dto.tags),
        status: SourceStatus.PENDING,
        originalName: this.safeOriginalName(file.originalname),
        storageKey,
        mimeType: file.mimetype,
        sizeBytes: String(file.size),
        uploadedBy: actor.id,
        groups: groupEntities,
      });
      const saved = await this.sources.save(source);
      const indexed = await this.rag.ingest({
        spaceId,
        sourceId: saved.sourceKey,
        version: saved.version,
        title: saved.title,
        file,
      });
      saved.status = indexed ? SourceStatus.AVAILABLE : SourceStatus.ERROR;
      const stored = await this.sources.save(saved);
      void this.notifyIndexed(actor.id, saved.title, indexed);
      return stored;
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async replace(
    spaceId: string,
    sourceId: string,
    file: Express.Multer.File | undefined,
    dto: SourceMetadataDto,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findScoped(spaceId, actor);
    this.validateFile(file);
    const current = await this.sources.findOne({
      where: { id: sourceId, spaceId, isCurrent: true, deletedAt: IsNull() },
      relations: { groups: true },
    });
    if (!current) throw new NotFoundException('Source introuvable.');
    const groups =
      dto.groupIds === undefined
        ? current.groups
        : await this.resolveGroups(dto.groupIds, space.schoolId);
    if (space.privacy === SpacePrivacy.GROUPS && !groups.length) {
      throw new BadRequestException(
        'Un espace réservé aux groupes exige au moins un groupe par source.',
      );
    }
    const storageKey = `document-sources/${spaceId}/${current.sourceKey}/upload-${randomUUID()}`;
    await this.storage.upload(storageKey, file.buffer, file.mimetype);
    try {
      return await this.dataSource.transaction(async (manager) => {
        const sourceRepo = manager.getRepository(DocumentSource);
        const locked = await sourceRepo.findOne({
          where: { id: sourceId, isCurrent: true, deletedAt: IsNull() },
          lock: { mode: 'pessimistic_write' },
        });
        if (!locked) throw new NotFoundException('Source introuvable.');
        const nextVersion = locked.version + 1;
        const next = sourceRepo.create({
          sourceKey: current.sourceKey,
          version: nextVersion,
          isCurrent: true,
          spaceId,
          title: dto.title?.trim() || current.title,
          author:
            dto.author !== undefined
              ? dto.author.trim() || null
              : current.author,
          documentDate: dto.documentDate ?? current.documentDate,
          tags:
            dto.tags === undefined
              ? current.tags
              : this.normalizeTags(dto.tags),
          status: SourceStatus.PENDING,
          originalName: this.safeOriginalName(file.originalname),
          storageKey,
          mimeType: file.mimetype,
          sizeBytes: String(file.size),
          uploadedBy: actor.id,
          groups,
        });
        locked.isCurrent = false;
        await sourceRepo.save(locked);
        const saved = await sourceRepo.save(next);
        const indexed = await this.rag.ingest({
          spaceId,
          sourceId: saved.sourceKey,
          version: saved.version,
          title: saved.title,
          file,
        });
        saved.status = indexed ? SourceStatus.AVAILABLE : SourceStatus.ERROR;
        void this.notifyIndexed(actor.id, saved.title, indexed);
        return sourceRepo.save(saved);
      });
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
  }

  async updateSource(
    spaceId: string,
    sourceId: string,
    dto: SourceMetadataDto,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findScoped(spaceId, actor);
    const source = await this.sources.findOne({
      where: { id: sourceId, spaceId, isCurrent: true, deletedAt: IsNull() },
      relations: { groups: true },
    });
    if (!source) throw new NotFoundException('Source introuvable.');
    if (dto.title !== undefined) source.title = dto.title.trim();
    if (dto.author !== undefined) source.author = dto.author.trim() || null;
    if (dto.documentDate !== undefined) source.documentDate = dto.documentDate;
    if (dto.tags !== undefined) source.tags = this.normalizeTags(dto.tags);
    if (dto.groupIds !== undefined) {
      source.groups = await this.resolveGroups(dto.groupIds, space.schoolId);
      if (space.privacy === SpacePrivacy.GROUPS && !source.groups.length) {
        throw new BadRequestException(
          'Un espace réservé aux groupes exige au moins un groupe par source.',
        );
      }
    }
    return this.sources.save(source);
  }

  async removeSource(
    spaceId: string,
    sourceId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.findScoped(spaceId, actor);
    const source = await this.sources.findOne({
      where: { id: sourceId, spaceId, isCurrent: true, deletedAt: IsNull() },
    });
    if (!source) throw new NotFoundException('Source introuvable.');
    await this.rag.deactivate(source.sourceKey);
    await this.sources.update(
      { sourceKey: source.sourceKey, deletedAt: IsNull() },
      { deletedAt: new Date(), isCurrent: false },
    );
  }

  async download(
    spaceId: string,
    sourceId: string,
    version: number | undefined,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findReadableSpace(spaceId, actor);
    const requested = await this.sources.findOne({
      where: { id: sourceId, spaceId, deletedAt: IsNull() },
    });
    if (!requested) throw new NotFoundException('Source introuvable.');
    const source = await this.sources.findOne({
      where: {
        sourceKey: requested.sourceKey,
        spaceId,
        ...(version === undefined ? { isCurrent: true } : { version }),
        deletedAt: IsNull(),
      },
      relations: { groups: true },
    });
    if (!source) throw new NotFoundException('Version de source introuvable.');
    if (
      !this.canManageSpaces(actor) &&
      !this.canReadSource(
        source,
        space,
        actor,
        new Set(await this.memberGroupIds(actor)),
      )
    ) {
      throw new NotFoundException('Version de source introuvable.');
    }
    return {
      url: await this.storage.getFileUrl(source.storageKey),
      expiresIn: 3600,
    };
  }

  private async findReadableSpace(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentSpace> {
    const space = await this.findScoped(id, actor);
    if (this.canManageSpaces(actor)) return space;
    const scopes = new Set(actor.documentScopes ?? []);
    if (
      space.privacy === SpacePrivacy.SCHOOL &&
      scopes.has(DocumentScope.School)
    )
      return space;
    if (
      space.privacy === SpacePrivacy.PRIVATE &&
      space.createdBy === actor.id &&
      scopes.has(DocumentScope.OwnDocuments)
    )
      return space;
    const groupIds = await this.memberGroupIds(actor);
    if (
      space.privacy === SpacePrivacy.GROUPS &&
      scopes.has(DocumentScope.AssignedSpaces) &&
      groupIds.length
    ) {
      const hasAccessibleSource = await this.sources
        .createQueryBuilder('source')
        .innerJoin('source.groups', 'group')
        .where('source.spaceId = :spaceId', { spaceId: id })
        .andWhere('source.isCurrent = true')
        .andWhere('source.deletedAt IS NULL')
        .andWhere('group.id IN (:...groupIds)', { groupIds })
        .getExists();
      if (hasAccessibleSource) return space;
    }
    throw new NotFoundException('Espace introuvable.');
  }

  private canReadSource(
    source: DocumentSource,
    space: DocumentSpace,
    actor: AuthenticatedUser,
    groupIds: Set<string>,
  ): boolean {
    const scopes = new Set(actor.documentScopes ?? []);
    const sourceGroupIds = source.groups?.map((group) => group.id) ?? [];
    if (sourceGroupIds.length) {
      return (
        scopes.has(DocumentScope.AssignedSpaces) &&
        sourceGroupIds.some((groupId) => groupIds.has(groupId))
      );
    }
    if (
      scopes.has(DocumentScope.OwnDocuments) &&
      source.uploadedBy === actor.id
    )
      return true;
    return (
      space.privacy === SpacePrivacy.SCHOOL && scopes.has(DocumentScope.School)
    );
  }

  private async memberGroupIds(actor: AuthenticatedUser): Promise<string[]> {
    if (!actor.schoolId) return [];
    const rows = await this.groups
      .createQueryBuilder('group')
      .innerJoin('group.members', 'member', 'member.id = :userId', {
        userId: actor.id,
      })
      .where('group.schoolId = :schoolId', { schoolId: actor.schoolId })
      .andWhere('group.isActive = true')
      .select('group.id', 'id')
      .getRawMany<{ id: string }>();
    return rows.map(({ id }) => id);
  }

  private canManageSpaces(actor: AuthenticatedUser): boolean {
    return (
      actor.roles.includes(RoleCode.PlatformAdmin) ||
      actor.permissions.includes('spaces.write')
    );
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '23505'
    );
  }

  private async findScoped(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentSpace> {
    const space = await this.spaces.findOne({
      where: { id, deletedAt: IsNull() },
      relations: { school: true },
    });
    if (
      !space ||
      (!actor.roles.includes(RoleCode.PlatformAdmin) &&
        space.schoolId !== actor.schoolId)
    ) {
      throw new NotFoundException('Espace introuvable.');
    }
    return space;
  }

  private resolveSchoolId(
    requested: string | undefined,
    actor: AuthenticatedUser,
    required: true,
  ): string;
  private resolveSchoolId(
    requested: string | undefined,
    actor: AuthenticatedUser,
    required?: false,
  ): string | null;
  private resolveSchoolId(
    requested: string | undefined,
    actor: AuthenticatedUser,
    required = false,
  ): string | null {
    if (actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (requested) return requested;
      if (required)
        throw new BadRequestException(
          'Un établissement doit être sélectionné.',
        );
      return null;
    }
    if (!actor.schoolId || (requested && requested !== actor.schoolId)) {
      throw new ForbiddenException(
        'Vous ne pouvez gérer que les espaces de votre établissement.',
      );
    }
    return actor.schoolId;
  }

  private async resolveGroups(
    ids: string[],
    schoolId: string,
  ): Promise<DocumentGroup[]> {
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length) return [];
    const groups = await this.groups.findBy(
      uniqueIds.map((id) => ({ id, schoolId, isActive: true })),
    );
    if (groups.length !== uniqueIds.length) {
      throw new BadRequestException(
        'Chaque groupe sélectionné doit appartenir au même établissement.',
      );
    }
    return groups;
  }

  private validateFile(
    file: Express.Multer.File | undefined,
  ): asserts file is Express.Multer.File {
    if (!file)
      throw new BadRequestException('Un fichier PDF ou image est requis.');
    if (file.size > MAX_FILE_BYTES)
      throw new BadRequestException(
        'La taille maximale autorisée est de 25 Mo.',
      );
    if (!ACCEPTED_TYPES.has(file.mimetype) || !this.matchesSignature(file)) {
      throw new BadRequestException(
        'Format non accepté. Utilisez un PDF, JPEG, PNG ou HEIC valide.',
      );
    }
  }

  private matchesSignature(file: Express.Multer.File): boolean {
    const bytes = file.buffer;
    if (file.mimetype === 'application/pdf')
      return bytes.subarray(0, 5).toString() === '%PDF-';
    if (file.mimetype === 'image/png')
      return bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (file.mimetype === 'image/jpeg')
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (file.mimetype === 'image/heic' || file.mimetype === 'image/heif') {
      return (
        bytes.subarray(4, 12).toString().includes('ftyp') &&
        /hei[cf]|mif1|msf1/.test(bytes.subarray(8, 16).toString())
      );
    }
    return false;
  }

  private normalizeTags(tags?: string[]): string[] {
    return [
      ...new Set((tags ?? []).map((tag) => tag.trim()).filter(Boolean)),
    ].slice(0, 30);
  }

  private safeOriginalName(name: string): string {
    return name.replace(/[\\/]/g, '_').slice(0, 500);
  }

  private fileTitle(name: string): string {
    return this.safeOriginalName(name)
      .replace(/\.[^.]+$/, '')
      .slice(0, 200);
  }
}
