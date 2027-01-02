import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query,
  Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CreateSpaceDto } from './dto/create-space.dto';
import { LocatePassageDto } from './dto/locate-passage.dto';
import { SourceMetadataDto } from './dto/source-metadata.dto';
import { UpdateSpaceDto } from './dto/update-space.dto';
import { SpacesService } from './spaces.service';

const sourceUpload = FileInterceptor('file', {
  limits: { fileSize: 25 * 1024 * 1024, files: 1 },
});

@Controller('spaces')
@Permissions('spaces.read')
export class SpacesController {
  constructor(private readonly spaces: SpacesService) {}

  @Get('schools')
  listSchools(@CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.listSchools(actor);
  }

  /** Classes et rôles proposés comme destinataires d'une source. */
  @Get('audience')
  @Permissions('spaces.write')
  audience(
    @Query('schoolId', new ParseUUIDPipe({ optional: true })) schoolId: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.audience(schoolId, actor);
  }

  @Get()
  findAll(@CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.findAll(actor);
  }

  @Post()
  @Permissions('spaces.write')
  create(@Body() dto: CreateSpaceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.create(dto, actor);
  }

  @Patch(':id')
  @Permissions('spaces.write')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateSpaceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.update(id, dto, actor);
  }

  @Delete(':id')
  @Permissions('spaces.write')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.remove(id, actor);
  }

  @Get(':spaceId/sources')
  sources(@Param('spaceId', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.spaces.sourcesInSpace(id, actor);
  }

  @Post(':spaceId/sources')
  @Permissions('spaces.write')
  @UseInterceptors(sourceUpload)
  upload(
    @Param('spaceId', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: SourceMetadataDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.upload(id, file, dto, actor);
  }

  @Post(':spaceId/sources/:sourceId/replace')
  @Permissions('spaces.write')
  @UseInterceptors(sourceUpload)
  replace(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: SourceMetadataDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.replace(spaceId, sourceId, file, dto, actor);
  }

  /** Relance l'indexation d'un document en erreur. */
  @Post(':spaceId/sources/:sourceId/retry')
  @Permissions('spaces.write')
  @HttpCode(200)
  retrySource(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.retrySource(spaceId, sourceId, actor);
  }

  @Patch(':spaceId/sources/:sourceId')
  @Permissions('spaces.write')
  updateSource(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Body() dto: SourceMetadataDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.updateSource(spaceId, sourceId, dto, actor);
  }

  @Delete(':spaceId/sources/:sourceId')
  @Permissions('spaces.write')
  removeSource(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.removeSource(spaceId, sourceId, actor);
  }

  @Get(':spaceId/sources/:sourceId/versions')
  sourceVersions(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.sourceVersions(spaceId, sourceId, actor);
  }

  @Get(':spaceId/sources/:sourceId/download')
  download(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Query('version', new ParseIntPipe({ optional: true })) version: number | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.spaces.download(spaceId, sourceId, version, actor);
  }

  /** Image de la page citée, avec le passage entouré (« Voir la preuve » sur le mobile). */
  @Get(':spaceId/sources/:sourceId/locate')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async locate(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Param('sourceId', ParseUUIDPipe) sourceId: string,
    @Query() { q, page, version }: LocatePassageDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const located = await this.spaces.locate(spaceId, sourceId, { excerpt: q, page, version }, actor);
    response.set({
      'Cache-Control': 'private, no-store',
      'X-Highlight-Count': String(located.count),
      'X-Page': String(located.page),
      'X-Page-Count': String(located.pageCount),
      'X-Highlight-Y': String(located.focusY),
    });
    return new StreamableFile(located.image, { type: 'image/png' });
  }
}
