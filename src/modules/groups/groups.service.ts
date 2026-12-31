import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import ExcelJS from 'exceljs';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, QueryFailedError, Repository } from 'typeorm';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RoleCode } from '../roles/roles.constants';
import { School } from '../schools/entities/school.entity';
import { User, UserStatus } from '../users/entities/user.entity';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { DocumentGroup } from './entities/document-group.entity';

const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 500;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface GroupMemberImportIssue {
  row: number;
  email: string;
  reason: string;
}

export interface GroupMemberImportResult {
  addedCount: number;
  alreadyMemberCount: number;
  ignoredCount: number;
  issues: GroupMemberImportIssue[];
}

@Injectable()
export class GroupsService {
  constructor(
    @InjectRepository(DocumentGroup) private readonly groups: Repository<DocumentGroup>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(School) private readonly schools: Repository<School>,
  ) {}

  async findAll(actor: AuthenticatedUser) {
    const query = this.groups
      .createQueryBuilder('group')
      .leftJoin('group.members', 'member')
      .addSelect('COUNT(member.id)', 'memberCount')
      .where('group.isActive = true')
      .groupBy('group.id')
      .orderBy('group.name', 'ASC');
    if (!actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (!actor.schoolId) throw new ForbiddenException('Aucun établissement associé à votre compte.');
      query.andWhere('group.schoolId = :schoolId', { schoolId: actor.schoolId });
    }
    const { entities, raw } = await query.getRawAndEntities();
    return entities.map((group, index) =>
      Object.assign({}, group, {
        memberCount: Number(raw[index]?.memberCount ?? 0),
      }),
    );
  }

  async create(dto: CreateGroupDto, actor: AuthenticatedUser) {
    const schoolId = this.resolveSchoolId(dto.schoolId, actor, true);
    const school = await this.schools.findOneBy({ id: schoolId });
    if (!school?.isActive) throw new BadRequestException('Établissement introuvable ou désactivé.');
    try {
      return await this.groups.save(this.groups.create({
        schoolId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
      }));
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Un groupe porte déjà ce nom dans cet établissement.');
      throw error;
    }
  }

  async update(id: string, dto: UpdateGroupDto, actor: AuthenticatedUser) {
    const group = await this.findScoped(id, actor);
    if (dto.schoolId && dto.schoolId !== group.schoolId) {
      throw new BadRequestException('Le groupe ne peut pas être déplacé vers un autre établissement.');
    }
    if (dto.name !== undefined) group.name = dto.name.trim();
    if (dto.description !== undefined) group.description = dto.description?.trim() || null;
    try {
      return await this.groups.save(group);
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('Un groupe porte déjà ce nom dans cet établissement.');
      throw error;
    }
  }

  async deactivate(id: string, actor: AuthenticatedUser): Promise<void> {
    const group = await this.findScoped(id, actor);
    group.isActive = false;
    await this.groups.save(group);
  }

  async members(id: string, actor: AuthenticatedUser) {
    const group = await this.findScoped(id, actor);
    return this.users.find({
      where: { groups: { id: group.id } },
      order: { lastName: 'ASC', firstName: 'ASC' },
      select: { id: true, email: true, firstName: true, lastName: true, status: true },
    });
  }

  async candidates(id: string, actor: AuthenticatedUser) {
    const group = await this.findScoped(id, actor);
    return this.users
      .createQueryBuilder('user')
      .where(
        '(user.schoolId = :schoolId OR EXISTS (SELECT 1 FROM role_assignments ra WHERE ra."userId" = user.id AND ra."schoolId" = :schoolId))',
        { schoolId: group.schoolId },
      )
      .andWhere('user.status != :suspended', { suspended: UserStatus.SUSPENDED })
      .andWhere(
        'NOT EXISTS (SELECT 1 FROM document_group_members membership WHERE membership."groupId" = :groupId AND membership."userId" = user.id)',
        { groupId: group.id },
      )
      .select(['user.id', 'user.email', 'user.firstName', 'user.lastName', 'user.status'])
      .orderBy('user.lastName', 'ASC')
      .addOrderBy('user.firstName', 'ASC')
      .getMany();
  }

  async addMember(id: string, userId: string, actor: AuthenticatedUser) {
    const group = await this.findScoped(id, actor);
    const user = await this.users.findOneBy({ id: userId });
    if (
      !user ||
      user.status === UserStatus.SUSPENDED ||
      !(await this.worksIn(user, group.schoolId))
    ) {
      throw new BadRequestException('L’utilisateur ne doit pas être suspendu et doit être rattaché au même établissement.');
    }
    const members = await this.members(id, actor);
    if (members.some((member) => member.id === userId)) {
      throw new ConflictException('Cet utilisateur appartient déjà au groupe.');
    }
    try {
      await this.groups.createQueryBuilder().relation(DocumentGroup, 'members').of(group).add(user);
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException('Cet utilisateur appartient déjà au groupe.');
      }
      throw error;
    }
    return this.members(id, actor);
  }

  async createMembersTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'CloseIA';
    const worksheet = workbook.addWorksheet('Membres');
    worksheet.addRow(['email']);
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF286FC0' },
    };
    worksheet.getColumn(1).width = 38;
    worksheet.views = [{ state: 'frozen', ySplit: 1 }];
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async importMembersFromExcel(
    id: string,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
  ): Promise<GroupMemberImportResult> {
    const group = await this.findScoped(id, actor);
    if (
      !file ||
      file.size > MAX_IMPORT_BYTES ||
      !file.originalname.toLocaleLowerCase('en').endsWith('.xlsx') ||
      file.buffer.subarray(0, 2).toString() !== 'PK'
    ) {
      throw new BadRequestException('Choisissez un fichier Excel .xlsx valide de 5 Mo maximum.');
    }

    const workbook = new ExcelJS.Workbook();
    try {
      const workbookBytes = new Uint8Array(file.buffer.byteLength);
      workbookBytes.set(file.buffer);
      await workbook.xlsx.load(workbookBytes.buffer);
    } catch {
      throw new BadRequestException('Le fichier Excel est illisible ou endommagé.');
    }

    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new BadRequestException('Le classeur ne contient aucune feuille.');
    if (worksheet.actualRowCount > MAX_IMPORT_ROWS + 1) {
      throw new BadRequestException(`Le fichier ne peut pas contenir plus de ${MAX_IMPORT_ROWS} lignes de membres.`);
    }

    let emailColumn = 0;
    worksheet.getRow(1).eachCell({ includeEmpty: false }, (cell, columnNumber) => {
      if (cell.text.trim().toLocaleLowerCase('fr') === 'email') emailColumn = columnNumber;
    });
    if (!emailColumn) {
      throw new BadRequestException('La première ligne doit contenir une colonne intitulée « email ».');
    }

    const issues: GroupMemberImportIssue[] = [];
    const rowsByEmail = new Map<string, number>();
    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const email = row.getCell(emailColumn).text.trim().toLocaleLowerCase('en');
      if (!email) return;
      if (!EMAIL_PATTERN.test(email)) {
        issues.push({ row: rowNumber, email, reason: 'Adresse e-mail invalide.' });
        return;
      }
      const firstRow = rowsByEmail.get(email);
      if (firstRow !== undefined) {
        issues.push({
          row: rowNumber,
          email,
          reason: `Adresse déjà présente à la ligne ${firstRow}.`,
        });
        return;
      }
      rowsByEmail.set(email, rowNumber);
    });

    if (!rowsByEmail.size && !issues.length) {
      throw new BadRequestException('Ajoutez au moins une adresse e-mail sous l’en-tête « email ».');
    }

    const emails = [...rowsByEmail.keys()];
    const eligibleUsers = emails.length
      ? await this.users.find({
          where: [
            { schoolId: group.schoolId },
            { assignments: { schoolId: group.schoolId } },
          ].map((school) => ({
            email: In(emails),
            status: Not(UserStatus.SUSPENDED),
            ...school,
          })),
          select: { id: true, email: true },
        })
      : [];
    const eligibleByEmail = new Map(eligibleUsers.map((user) => [user.email.toLowerCase(), user]));

    for (const [email, row] of rowsByEmail) {
      if (!eligibleByEmail.has(email)) {
        issues.push({
          row,
          email,
          reason: 'Compte introuvable ou suspendu dans cet établissement. Aucun compte n’a été créé.',
        });
      }
    }

    const existingMembers = await this.members(id, actor);
    const existingIds = new Set(existingMembers.map((member) => member.id));
    const usersToAdd = eligibleUsers.filter((user) => !existingIds.has(user.id));
    let addedCount = 0;

    if (usersToAdd.length) {
      const result = await this.groups.manager
        .createQueryBuilder()
        .insert()
        .into('document_group_members')
        .values(usersToAdd.map((user) => ({ groupId: id, userId: user.id })))
        .orIgnore()
        .returning('"userId"')
        .execute();
      addedCount = result.raw.length;
    }

    const alreadyMemberCount = eligibleUsers.length - usersToAdd.length;
    return {
      addedCount,
      alreadyMemberCount: alreadyMemberCount + usersToAdd.length - addedCount,
      ignoredCount: issues.length,
      issues: issues.sort((left, right) => left.row - right.row),
    };
  }

  async removeMember(id: string, userId: string, actor: AuthenticatedUser): Promise<void> {
    const group = await this.findScoped(id, actor);
    const user = await this.users.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Utilisateur introuvable.');
    await this.groups.createQueryBuilder().relation(DocumentGroup, 'members').of(group).remove(user);
  }

  /** Remplace les groupes d'un utilisateur dans une école (page Affectations). */
  async setUserGroups(
    userId: string,
    groupIds: string[],
    actor: AuthenticatedUser,
    requestedSchoolId?: string,
  ) {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { groups: true },
    });
    const schoolId = requestedSchoolId ?? user?.schoolId ?? null;
    if (
      !user ||
      (!actor.roles.includes(RoleCode.PlatformAdmin) && schoolId !== actor.schoolId) ||
      (schoolId && !(await this.worksIn(user, schoolId)))
    ) {
      throw new NotFoundException('Utilisateur introuvable.');
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new BadRequestException('Réactivez ce compte avant de modifier ses groupes.');
    }
    const ids = [...new Set(groupIds)];
    const wanted = ids.length
      ? await this.groups.findBy({ id: In(ids), isActive: true, schoolId: schoolId ?? undefined })
      : [];
    if (!schoolId || wanted.length !== ids.length) {
      throw new BadRequestException(
        'Chaque groupe sélectionné doit appartenir au même établissement.',
      );
    }
    // Les groupes désactivés et ceux des autres écoles ne changent pas.
    const current = user.groups
      .filter((group) => group.isActive && group.schoolId === schoolId)
      .map((group) => group.id);
    await this.users
      .createQueryBuilder()
      .relation(User, 'groups')
      .of(userId)
      .addAndRemove(
        ids.filter((id) => !current.includes(id)),
        current.filter((id) => !ids.includes(id)),
      );
    return wanted
      .map(({ id, name }) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }

  /** École de son compte, ou école où un rôle lui a été attribué. */
  private async worksIn(user: User, schoolId: string): Promise<boolean> {
    return (
      user.schoolId === schoolId ||
      this.users.existsBy({ id: user.id, assignments: { schoolId } })
    );
  }

  async findScoped(id: string, actor: AuthenticatedUser): Promise<DocumentGroup> {
    const group = await this.groups.findOneBy({ id, isActive: true });
    if (!group || (!actor.roles.includes(RoleCode.PlatformAdmin) && group.schoolId !== actor.schoolId)) {
      throw new NotFoundException('Groupe introuvable.');
    }
    return group;
  }

  private resolveSchoolId(requested: string | undefined, actor: AuthenticatedUser, required: true): string;
  private resolveSchoolId(requested: string | undefined, actor: AuthenticatedUser, required?: false): string | null;
  private resolveSchoolId(requested: string | undefined, actor: AuthenticatedUser, required = false): string | null {
    if (actor.roles.includes(RoleCode.PlatformAdmin)) {
      if (requested) return requested;
      if (required) throw new BadRequestException('Un établissement doit être sélectionné.');
      return null;
    }
    if (!actor.schoolId || (requested && requested !== actor.schoolId)) {
      throw new ForbiddenException('Vous ne pouvez gérer que les groupes de votre établissement.');
    }
    return actor.schoolId;
  }

  private isUniqueViolation(error: unknown): boolean {
    return error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '23505';
  }
}
