import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { GoogleLoginDto } from './dto/google-login.dto';
import { GoogleCodeLoginDto } from './dto/google-code-login.dto';
import { PasswordLoginDto } from './dto/password-login.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ReqMeta } from '../../common/decorators/request-meta.decorator';
import type { RequestMeta } from '../../common/decorators/request-meta.decorator';
import { ChangeAccountPasswordDto } from './dto/change-account-password.dto';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { SwitchSchoolDto } from './dto/switch-school.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Portail web : code d'autorisation du bouton Google personnalisé. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('google/code')
  @HttpCode(200)
  googleCode(@Body() dto: GoogleCodeLoginDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.loginWithGoogleCode(dto, meta);
  }

  /** Mobile : jeton d'identité Google. */
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('google')
  @HttpCode(200)
  google(@Body() dto: GoogleLoginDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.loginWithGoogle(dto, meta);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: PasswordLoginDto, @ReqMeta() meta: RequestMeta) {
    return this.auth.loginWithPassword(dto, meta);
  }

  /** Envoie un lien aux administrateurs. La réponse ne dit jamais si le compte existe. */
  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('password-forgot')
  @HttpCode(200)
  requestPasswordReset(@Body() dto: ForgotPasswordDto) {
    return this.auth.requestPasswordReset(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password-reset')
  @HttpCode(200)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @ApiBearerAuth()
  @Permissions('users.write')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('users/:id/access-email')
  @HttpCode(200)
  sendAccountAccessEmail(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.auth.sendAccountAccessEmail(id, actor);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user);
  }

  @ApiBearerAuth()
  @Get('schools')
  listSchools(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.listSchools(user);
  }

  @ApiBearerAuth()
  @Put('school')
  switchSchool(@CurrentUser() user: AuthenticatedUser, @Body() dto: SwitchSchoolDto) {
    return this.auth.switchSchool(dto.schoolId, user);
  }

  @ApiBearerAuth()
  @Patch('profile')
  updateAccountProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateAccountProfileDto,
  ) {
    return this.auth.updateAccountProfile(user, dto);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Patch('password')
  changeAccountPassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangeAccountPasswordDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.auth.changeAccountPassword(user.id, dto, meta);
  }

  /** Déconnexion de l'appareil courant. */
  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.auth.logout(user.id, user.sessionId);
  }

  /** Déconnexion de tous les appareils. */
  @ApiBearerAuth()
  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.auth.logoutAll(user.id);
  }
}
