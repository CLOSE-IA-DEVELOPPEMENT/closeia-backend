import {
  Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Put,
  StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AntivirusInterceptor } from '../../antivirus/antivirus.interceptor';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CreateGroupDto } from './dto/create-group.dto';
import { GroupMemberDto } from './dto/group-member.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { UserGroupsDto } from './dto/user-groups.dto';
import { GroupsService } from './groups.service';

@Controller('groups')
@Permissions('groups.read')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  findAll(@CurrentUser() actor: AuthenticatedUser) {
    return this.groups.findAll(actor);
  }

  @Post()
  @Permissions('groups.write')
  create(@Body() dto: CreateGroupDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.create(dto, actor);
  }

  @Put('users/:userId')
  @Permissions('groups.write')
  setUserGroups(
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: UserGroupsDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.groups.setUserGroups(userId, dto.groupIds, actor, dto.schoolId);
  }

  @Patch(':id')
  @Permissions('groups.write')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGroupDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.update(id, dto, actor);
  }

  @Delete(':id')
  @Permissions('groups.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  deactivate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.deactivate(id, actor);
  }

  @Get(':id/members')
  members(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.members(id, actor);
  }

  @Get(':id/candidates')
  @Permissions('groups.write')
  candidates(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.candidates(id, actor);
  }

  @Post(':id/members')
  @Permissions('groups.write')
  addMember(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GroupMemberDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.groups.addMember(id, dto.userId, actor);
  }

  @Get('members/template')
  @Permissions('groups.write')
  async membersTemplate() {
    const file = await this.groups.createMembersTemplate();
    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="modele-membres-groupe.xlsx"',
    });
  }

  @Post(':id/members/import')
  @Permissions('groups.write')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  }), AntivirusInterceptor)
  importMembers(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.groups.importMembersFromExcel(id, file, actor);
  }

  @Delete(':id/members/:userId')
  @Permissions('groups.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.groups.removeMember(id, userId, actor);
  }
}
