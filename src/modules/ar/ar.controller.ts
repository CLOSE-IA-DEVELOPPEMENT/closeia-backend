import {
  Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { AntivirusInterceptor } from '../../antivirus/antivirus.interceptor';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ArService } from './ar.service';
import { CreatePlaceDto } from './dto/create-place.dto';
import { UpdatePlaceDto } from './dto/update-place.dto';

const imageUpload = FileInterceptor('image', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } });

@Controller('ar')
@Permissions('spaces.read')
export class ArController {
  constructor(private readonly ar: ArService) {}

  // L'analyse coûte un appel au modèle : 10 photos par minute et par utilisateur suffisent.
  @Post('analyze')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(imageUpload, AntivirusInterceptor)
  analyze(
    @UploadedFile() image: Express.Multer.File | undefined,
    @Body() body: { question?: string; language?: string },
  ) {
    return this.ar.analyze(image, {
      question: typeof body.question === 'string' ? body.question.slice(0, 500) : undefined,
      language: typeof body.language === 'string' ? body.language.slice(0, 5) : undefined,
    });
  }

  @Get('places')
  places(@CurrentUser() actor: AuthenticatedUser) {
    return this.ar.listPlaces(actor);
  }

  @Post('places')
  @Permissions('spaces.write')
  createPlace(@Body() dto: CreatePlaceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.ar.createPlace(dto, actor);
  }

  @Patch('places/:id')
  @Permissions('spaces.write')
  updatePlace(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePlaceDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ar.updatePlace(id, dto, actor);
  }

  // Étiquette à imprimer et à coller devant le lieu.
  @Get('places/:id/qr')
  @Permissions('spaces.write')
  @Header('Content-Type', 'image/svg+xml')
  placeQr(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.ar.placeQr(id, actor);
  }

  @Delete('places/:id')
  @Permissions('spaces.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  removePlace(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.ar.removePlace(id, actor);
  }
}
