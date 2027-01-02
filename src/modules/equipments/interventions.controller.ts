import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AntivirusInterceptor } from '../../antivirus/antivirus.interceptor';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AddPhotoDto, CompleteInterventionDto, QueryInterventionsDto } from './dto/intervention.dto';
import { InterventionsService, MAX_PHOTO_BYTES } from './interventions.service';

@ApiTags('interventions')
@ApiBearerAuth()
@Controller()
@Permissions('spaces.read')
export class InterventionsController {
  constructor(private readonly interventions: InterventionsService) {}

  @Post('equipments/:id/interventions')
  start(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.interventions.start(id, actor);
  }

  @Get('interventions')
  findAll(@Query() query: QueryInterventionsDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.interventions.findAll(query, actor);
  }

  @Get('interventions/:id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.interventions.findOne(id, actor);
  }

  @Post('interventions/:id/steps/:stepId/confirm')
  @HttpCode(200)
  confirmStep(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('stepId', ParseUUIDPipe) stepId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.interventions.confirmStep(id, stepId, actor);
  }

  /** Photo déjà annotée par l'application mobile. */
  @Post('interventions/:id/photos')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }),
    AntivirusInterceptor,
  )
  addPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: AddPhotoDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.interventions.addPhoto(id, file, dto.stepId, actor);
  }

  @Post('interventions/:id/complete')
  @HttpCode(200)
  complete(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteInterventionDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.interventions.complete(id, dto.note, actor);
  }
}
