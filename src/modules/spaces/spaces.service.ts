import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  In,
  IsNull,
  QueryFailedError,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DocumentGroup } from '../groups/entities/document-group.entity';
import { DocumentScope, RoleCode } from '../roles/roles.constants';
import { Role } from '../roles/entities/role.entity';
import { School } from '../schools/entities/school.entity';
import { User } from '../users/entities/user.entity';
import { StorageService } from '../../storage/storage.service';
import { CreateSpaceDto } from './dto/create-space.dto';
import { SourceMetadataDto } from './dto/source-metadata.dto';
import { UpdateSpaceDto } from './dto/update-space.dto';
import {
  DocumentSource,
  SourceStatus,
} from './entities/document-source.entity';
import { DocumentSpace, SpacePrivacy } from './entities/document-space.entity';
import { AntivirusService } from '../../antivirus/antivirus.service';
import { RagService, type LocatedPassage, type RagIngestResult } from '../../rag/rag.service';
import {
  NotificationsService,
  type NotificationInput,
} from '../notifications/notifications.service';

/** Au-delà, un traitement encore « en cours » a été interrompu (redémarrage du serveur). */
const STUCK_AFTER_MS = 5 * 60_000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/heic',
  'image/heif',
]);

interface Reader {
  id: string;
  /** Peut gérer les espaces : voit tout ce que son établissement contient. */
  manager: boolean;
  scopes: Set<string>;
  roles: Set<string>;
  className: string | null;
  groupIds: Set<string>;
}

/** « 3e A » et « 3E  a » désignent la même classe. */
const normalized = (name: string): string =>
  name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');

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
    private readonly antivirus: AntivirusService,
    private readonly notifications: NotificationsService,
  ) {}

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
      .leftJoinAndSelect('space.groups', 'group', 'group.isActive = true')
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
    return this.withDocumentCounts(await query.getMany(), actor);
  }

  /**
   * Ne garde que les espaces lisibles par CET utilisateur et leur ajoute : le nombre de documents
   * qu'il peut lire (documentCount), ceux en cours de traitement (processingCount) et les groupes
   * qui lui donnent accès (tous les groupes pour un gestionnaire). « groupIds » : groupes de l'espace.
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
    const reader = await this.reader(actor);
    return spaces.flatMap((space) => {
      const own = sources.filter((source) => source.spaceId === space.id);
      if (!this.canReadSpace(space, own, reader)) return [];
      const readable = own.filter((source) =>
        this.canReadSource(source, space, reader),
      );
      const spaceGroups = this.visibleGroups(space.groups, reader);
      const groups = new Map(
        [
          ...spaceGroups,
          ...readable.flatMap((source) =>
            this.visibleGroups(source.groups, reader),
          ),
        ].map(({ id, name }) => [id, { id, name }] as const),
      );
      return [
        {
          ...space,
          groups: [...groups.values()].sort((a, b) =>
            a.name.localeCompare(b.name, 'fr'),
          ),
          groupIds: spaceGroups.map(({ id }) => id),
          documentCount: readable.length,
          processingCount: readable.filter(
            (source) =>
              source.status === SourceStatus.PENDING ||
              source.status === SourceStatus.PROCESSING,
          ).length,
        },
      ];
    });
  }

  async audience(schoolId: string | undefined, actor: AuthenticatedUser) {
    const scope = this.resolveSchoolId(schoolId, actor);
    const query = this.dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .select('DISTINCT user.className', 'className')
      .where('user.className IS NOT NULL');
    if (scope) query.andWhere('user.schoolId = :scope', { scope });
    const [classes, roles] = await Promise.all([
      query.getRawMany<{ className: string }>(),
      this.dataSource.getRepository(Role).find({ order: { name: 'ASC' } }),
    ]);
    const names = new Map(
      classes.map(({ className }) => [normalized(className), className.trim()]),
    );
    return {
      classNames: [...names.values()].sort((a, b) => a.localeCompare(b, 'fr')),
      // Un gestionnaire voit déjà tout : inutile de le proposer.
      roles: roles
        .filter((role) => !role.permissions.includes('spaces.write'))
        .map(({ code, name }) => ({ code, name })),
    };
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
      groups: await this.spaceGroups(
        dto.privacy ?? SpacePrivacy.PRIVATE,
        dto.groupIds ?? [],
        schoolId,
      ),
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
    const privacy = dto.privacy ?? space.privacy;
    if (privacy !== space.privacy || dto.groupIds !== undefined) {
      space.groups = await this.spaceGroups(
        privacy,
        dto.groupIds ?? space.groups.map(({ id: groupId }) => groupId),
        space.schoolId,
      );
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
    return this.readableSources(sources, space, await this.reader(actor));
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
    if (!this.canReadSource(source, space, await this.reader(actor))) {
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
    return this.readableSources(versions, space, await this.reader(actor));
  }

  async upload(
    spaceId: string,
    file: Express.Multer.File | undefined,
    dto: SourceMetadataDto,
    actor: AuthenticatedUser,
  ) {
    const space = await this.findScoped(spaceId, actor);
    this.validateFile(file);
    const audience = await this.sourceAudience(dto, space);
    await this.antivirus.assertClean(file.buffer);
    const sourceKey = randomUUID();
    const storageKey = `document-sources/${spaceId}/${sourceKey}/v1`;
    await this.storage.upload(storageKey, file.buffer, file.mimetype);
    let stored: DocumentSource;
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
        ...audience,
      });
      const saved = await this.sources.save(source);
      this.applyIngest(saved, await this.index(saved, file));
      stored = await this.sources.save(saved);
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
    await this.announceResult(stored, space, actor.id);
    return stored;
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
    const audience = await this.sourceAudience(dto, space, current);
    await this.antivirus.assertClean(file.buffer);
    const storageKey = `document-sources/${spaceId}/${current.sourceKey}/upload-${randomUUID()}`;
    await this.storage.upload(storageKey, file.buffer, file.mimetype);
    let stored: DocumentSource;
    try {
      stored = await this.dataSource.transaction(async (manager) => {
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
          ...audience,
        });
        locked.isCurrent = false;
        await sourceRepo.save(locked);
        const saved = await sourceRepo.save(next);
        this.applyIngest(saved, await this.index(saved, file));
        return sourceRepo.save(saved);
      });
    } catch (error) {
      await this.storage.delete(storageKey);
      throw error;
    }
    await this.announceResult(stored, space, actor.id);
    return stored;
  }

  /** Relance l'indexation d'un document en erreur, à partir du fichier déjà enregistré. */
  async retrySource(
    spaceId: string,
    sourceId: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentSource> {
    await this.findScoped(spaceId, actor);
    const where = { id: sourceId, spaceId, isCurrent: true, deletedAt: IsNull() };
    const source = await this.sources.findOne({ where, relations: { groups: true } });
    if (!source) throw new NotFoundException('Source introuvable.');
    // Réservation en une seule requête : un double clic ne lance pas deux traitements.
    const claimed = await this.sources
      .createQueryBuilder()
      .update()
      .set({ status: SourceStatus.PROCESSING, statusDetail: null })
      .where('id = :sourceId AND "isCurrent" = true AND "deletedAt" IS NULL', { sourceId })
      .andWhere(
        '(status = :error OR (status IN (:...running) AND "updatedAt" < :stuckBefore))',
        {
          error: SourceStatus.ERROR,
          running: [SourceStatus.PENDING, SourceStatus.PROCESSING],
          stuckBefore: new Date(Date.now() - STUCK_AFTER_MS),
        },
      )
      .execute();
    if (!claimed.affected) {
      throw new ConflictException(
        'Ce document est déjà disponible ou en cours de traitement.',
      );
    }
    let result: RagIngestResult;
    try {
      result = await this.index(source, {
        buffer: await this.storage.download(source.storageKey),
        mimetype: source.mimeType,
        originalname: source.originalName,
      });
    } catch {
      result = {
        indexed: false,
        reason: 'Le fichier enregistré n’a pas pu être relu. Réessayez, ou remplacez le fichier.',
      };
    }
    this.applyIngest(source, result);
    await this.sources.update(
      { id: source.id },
      { status: source.status, statusDetail: source.statusDetail },
    );
    return source;
  }

  private index(
    source: DocumentSource,
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'originalname'>,
  ): Promise<RagIngestResult> {
    return this.rag.ingest({
      spaceId: source.spaceId,
      sourceId: source.sourceKey,
      version: source.version,
      title: source.title,
      file,
    });
  }

  private applyIngest(source: DocumentSource, result: RagIngestResult): void {
    source.status = result.indexed ? SourceStatus.AVAILABLE : SourceStatus.ERROR;
    source.statusDetail = result.indexed ? null : result.reason;
  }

  /**
   * Prévient la personne qui a importé le document (portail et téléphone) ;
   * en cas d'erreur, les autres administrateurs sont alertés aussi.
   */
  private async announceResult(
    source: DocumentSource,
    space: DocumentSpace,
    uploaderId: string,
  ): Promise<void> {
    const failed = source.status === SourceStatus.ERROR;
    const input: NotificationInput = {
      kind: failed ? 'danger' : 'success',
      category: 'document',
      title: failed ? 'Document en erreur' : 'Document prêt',
      message: failed
        ? `« ${source.title} » (espace ${space.name}) n’a pas pu être indexé. ${source.statusDetail ?? ''}`.trim()
        : `« ${source.title} » est prêt : vous pouvez poser vos questions dessus.`,
      link: `/spaces?space=${space.id}`,
    };
    try {
      await this.notifications.createForUser(uploaderId, { ...input, push: true });
    } catch (error) {
      // Le document est déjà enregistré : une notification manquée ne doit pas faire échouer l'import.
      this.logger.warn(
        `Notification de traitement non créée : ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (failed) await this.notifications.notifyAdmins(space.schoolId, input, uploaderId);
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
    Object.assign(source, await this.sourceAudience(dto, space, source));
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
    const source = await this.readableVersion(spaceId, sourceId, version, actor);
    return {
      url: await this.storage.getFileUrl(source.storageKey),
      expiresIn: 3600,
    };
  }

  /** Page citée par l'assistant, avec le passage entouré. Mêmes droits que le téléchargement. */
  async locate(
    spaceId: string,
    sourceId: string,
    passage: { version?: number; page: number; excerpt: string },
    actor: AuthenticatedUser,
  ): Promise<LocatedPassage> {
    const source = await this.readableVersion(spaceId, sourceId, passage.version, actor);
    return this.rag.locate({
      file: {
        buffer: await this.storage.download(source.storageKey),
        mimetype: source.mimeType,
        originalname: source.originalName,
      },
      page: passage.page,
      excerpt: passage.excerpt,
    });
  }

  /** Version demandée (ou actuelle) d'une source, si l'utilisateur a le droit de la lire. */
  private async readableVersion(
    spaceId: string,
    sourceId: string,
    version: number | undefined,
    actor: AuthenticatedUser,
  ): Promise<DocumentSource> {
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
    if (!this.canReadSource(source, space, await this.reader(actor))) {
      throw new NotFoundException('Version de source introuvable.');
    }
    return source;
  }

  private async findReadableSpace(
    id: string,
    actor: AuthenticatedUser,
  ): Promise<DocumentSpace> {
    const space = await this.findScoped(id, actor);
    const reader = await this.reader(actor);
    if (reader.manager) return space;
    const sources = await this.sources.find({
      where: { spaceId: id, isCurrent: true, deletedAt: IsNull() },
      relations: { groups: true },
    });
    if (!this.canReadSpace(space, sources, reader))
      throw new NotFoundException('Espace introuvable.');
    return space;
  }

  /** Ce qui décide des accès d'un utilisateur : groupes actifs, classe, rôles et périmètre. */
  private async reader(actor: AuthenticatedUser): Promise<Reader> {
    const manager = this.canManageSpaces(actor);
    const user =
      manager || !actor.schoolId
        ? null
        : await this.dataSource.getRepository(User).findOne({
            where: { id: actor.id },
            relations: { groups: true },
          });
    return {
      id: actor.id,
      manager,
      scopes: new Set(actor.documentScopes ?? []),
      roles: new Set(actor.roles),
      className: user?.className ? normalized(user.className) : null,
      groupIds: new Set(
        (user?.groups ?? [])
          .filter((group) => group.isActive && group.schoolId === actor.schoolId)
          .map((group) => group.id),
      ),
    };
  }

  private canReadSpace(
    space: DocumentSpace,
    sources: DocumentSource[],
    reader: Reader,
  ): boolean {
    if (reader.manager || this.isMember(space, reader)) return true;
    if (
      space.createdBy === reader.id &&
      reader.scopes.has(DocumentScope.OwnDocuments)
    )
      return true;
    // Document explicitement partagé avec lui (invité, par exemple) dans un espace de l'école.
    return (
      space.privacy === SpacePrivacy.SCHOOL &&
      sources.some((source) => this.canReadSource(source, space, reader))
    );
  }

  /**
   * - Espace « Groupes » : il faut appartenir à l'un de ses groupes.
   * - Source avec destinataires (groupes, classes, rôles) : il faut en remplir au moins un.
   * - Espace privé : seulement ses propres documents.
   */
  private canReadSource(
    source: DocumentSource,
    space: DocumentSpace,
    reader: Reader,
  ): boolean {
    if (reader.manager) return true;
    const own = reader.scopes.has(DocumentScope.OwnDocuments);
    if (own && source.uploadedBy === reader.id) return true;
    if (space.privacy === SpacePrivacy.PRIVATE) return false;

    const groups = source.groups ?? [];
    const classNames = source.classNames ?? [];
    const roleCodes = source.roleCodes ?? [];
    const member = this.isMember(space, reader);
    if (!groups.length && !classNames.length && !roleCodes.length) return member;

    const targeted =
      reader.scopes.has(DocumentScope.AssignedSpaces) &&
      (groups.some((group) => reader.groupIds.has(group.id)) ||
        classNames.some((name) => normalized(name) === reader.className) ||
        roleCodes.some((code) => reader.roles.has(code)));
    return targeted && (space.privacy === SpacePrivacy.SCHOOL || member);
  }

  /** Accès à l'ensemble de l'espace, hors destinataires particuliers d'une source. */
  private isMember(space: DocumentSpace, reader: Reader): boolean {
    if (space.privacy === SpacePrivacy.SCHOOL)
      return reader.scopes.has(DocumentScope.School);
    return (
      space.privacy === SpacePrivacy.GROUPS &&
      reader.scopes.has(DocumentScope.AssignedSpaces) &&
      (space.groups ?? []).some((group) => reader.groupIds.has(group.id))
    );
  }

  /** Sources lisibles, sans le nom des groupes dont l'utilisateur n'est pas membre. */
  private readableSources(
    sources: DocumentSource[],
    space: DocumentSpace,
    reader: Reader,
  ): DocumentSource[] {
    if (reader.manager) return sources;
    return sources
      .filter((source) => this.canReadSource(source, space, reader))
      .map((source) =>
        Object.assign(source, {
          groups: this.visibleGroups(source.groups, reader),
        }),
      );
  }

  private visibleGroups(
    groups: DocumentGroup[] | undefined,
    reader: Reader,
  ): DocumentGroup[] {
    return (groups ?? []).filter((group) =>
      reader.manager ? group.isActive : reader.groupIds.has(group.id),
    );
  }

  /** Groupes d'un espace : au moins un si l'accès est réservé aux groupes, aucun sinon. */
  private async spaceGroups(
    privacy: SpacePrivacy,
    groupIds: string[],
    schoolId: string,
  ): Promise<DocumentGroup[]> {
    if (privacy !== SpacePrivacy.GROUPS) return [];
    if (!groupIds.length) {
      throw new BadRequestException(
        'Choisissez au moins un groupe auquel appartient cet espace.',
      );
    }
    return this.resolveGroups(groupIds, schoolId);
  }

  /** Destinataires d'une source. Champ absent : valeur actuelle conservée. */
  private async sourceAudience(
    dto: SourceMetadataDto,
    space: DocumentSpace,
    current?: DocumentSource,
  ): Promise<Pick<DocumentSource, 'groups' | 'classNames' | 'roleCodes'>> {
    const groups =
      dto.groupIds === undefined
        ? (current?.groups ?? [])
        : await this.resolveGroups(dto.groupIds, space.schoolId);
    const classNames =
      dto.classNames === undefined
        ? (current?.classNames ?? [])
        : [
            ...new Map(
              dto.classNames
                .map((name) => name.trim())
                .filter(Boolean)
                .map((name) => [normalized(name), name] as const),
            ).values(),
          ];
    const roleCodes =
      dto.roleCodes === undefined
        ? (current?.roleCodes ?? [])
        : [...new Set(dto.roleCodes)];
    const changed =
      dto.groupIds?.length || dto.classNames?.length || dto.roleCodes?.length;
    if (changed && space.privacy === SpacePrivacy.PRIVATE) {
      throw new BadRequestException(
        'Un espace privé ne peut pas être partagé. Changez d’abord sa confidentialité.',
      );
    }
    if (dto.groupIds?.length && space.privacy === SpacePrivacy.GROUPS) {
      const allowed = new Set((space.groups ?? []).map(({ id }) => id));
      if (groups.some(({ id }) => !allowed.has(id))) {
        throw new BadRequestException(
          'Une source ne peut être réservée qu’aux groupes de son espace.',
        );
      }
    }
    if (dto.roleCodes?.length) {
      const known = await this.dataSource
        .getRepository(Role)
        .countBy({ code: In(roleCodes) });
      if (known !== roleCodes.length)
        throw new BadRequestException('Un des rôles choisis est introuvable.');
    }
    return { groups, classNames, roleCodes };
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
      relations: { school: true, groups: true },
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
