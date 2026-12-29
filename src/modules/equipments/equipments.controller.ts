import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AssistEquipmentDto } from './dto/assist-equipment.dto';
import { CreateEquipmentDto, UpdateEquipmentDto } from './dto/equipment.dto';
import { EquipmentAssistService } from './equipment-assist.service';
import { EquipmentsService } from './equipments.service';

@ApiTags('equipments')
@ApiBearerAuth()
@Controller()
@Permissions('spaces.read')
export class EquipmentsController {
  constructor(
    private readonly equipments: EquipmentsService,
    private readonly assistant: EquipmentAssistService,
  ) {}

  @Get('spaces/:spaceId/equipments')
  findInSpace(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.equipments.findInSpace(spaceId, actor);
  }

  @Post('spaces/:spaceId/equipments')
  @Permissions('spaces.write')
  create(
    @Param('spaceId', ParseUUIDPipe) spaceId: string,
    @Body() dto: CreateEquipmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.equipments.create(spaceId, dto, actor);
  }

  @Get('equipments/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.equipments.findOne(id, actor);
  }

  @Patch('equipments/:id')
  @Permissions('spaces.write')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEquipmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.equipments.update(id, dto, actor);
  }

  @Delete('equipments/:id')
  @HttpCode(204)
  @Permissions('spaces.write')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.equipments.remove(id, actor);
  }

  @Get('equipments/:id/qr')
  @Permissions('spaces.write')
  @Header('Content-Type', 'image/svg+xml')
  qrCode(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.equipments.qrCode(id, actor);
  }

  @Post('equipments/:id/assist')
  @HttpCode(200)
  @Permissions('spaces.read', 'chat.use')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  assist(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssistEquipmentDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Res({ passthrough: true }) response: Response,
  ) {
    // L'utilisateur a quitté l'écran : inutile de laisser l'IA terminer.
    const abort = new AbortController();
    response.on('close', () => abort.abort());
    return this.assistant.assist(id, dto, actor, abort.signal);
  }
}
