import {
  Controller,
  Delete,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AntivirusInterceptor } from '../../antivirus/antivirus.interceptor';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ProfilePhotoService } from './profile-photo.service';
import { UsersService } from './users.service';

const photoUpload = FileInterceptor('photo', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } });

@ApiTags('auth')
@Controller('auth')
export class ProfilePhotoController {
  constructor(
    private readonly photos: ProfilePhotoService,
    private readonly users: UsersService,
  ) {}

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('profile/photo')
  @UseInterceptors(photoUpload, AntivirusInterceptor)
  async replace(
    @UploadedFile() photo: Express.Multer.File | undefined,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    await this.photos.replace(actor.id, photo);
    return this.users.getAccountProfile(actor.id, actor.schoolId);
  }

  @ApiBearerAuth()
  @Delete('profile/photo')
  async remove(@CurrentUser() actor: AuthenticatedUser) {
    await this.photos.remove(actor.id);
    return this.users.getAccountProfile(actor.id, actor.schoolId);
  }

  /** Publique, car une balise <img> n'envoie pas de jeton ; l'identifiant est impossible à deviner. */
  @Public()
  @Get('photos/:photoId')
  @Header('Cache-Control', 'private, max-age=86400')
  @Header('Cross-Origin-Resource-Policy', 'cross-origin')
  async read(@Param('photoId', ParseUUIDPipe) photoId: string): Promise<StreamableFile> {
    const { content, type } = await this.photos.read(photoId);
    return new StreamableFile(content, { type, length: content.length });
  }
}
