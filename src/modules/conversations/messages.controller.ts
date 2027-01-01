import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Body,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { MessagePageQueryDto } from './dto/message-page-query.dto';
import { ReportMessageDto } from './dto/report-message.dto';
import { ConversationsService } from './conversations.service';

@Controller('messages')
@Permissions('chat.use')
export class MessagesController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get('saved')
  listSaved(
    @Query() query: MessagePageQueryDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.conversations.listSavedMessages(actor, query);
  }

  /** « Mes signalements » : ceux de l'utilisateur connecté, avec la réponse de l'administration. */
  @Get('reported')
  listReported(@CurrentUser() actor: AuthenticatedUser) {
    return this.conversations.listOwnReports(actor);
  }

  @Post(':id/save')
  @HttpCode(HttpStatus.NO_CONTENT)
  async save(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.setSaved(id, actor, true);
  }

  @Delete(':id/save')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unsave(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.setSaved(id, actor, false);
  }

  @Post(':id/report')
  @HttpCode(HttpStatus.NO_CONTENT)
  async report(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto?: ReportMessageDto,
  ): Promise<void> {
    await this.conversations.report(id, actor, dto);
  }

  /** Retire un signalement traité de la liste de l'étudiant. */
  @Delete(':id/report')
  @HttpCode(HttpStatus.NO_CONTENT)
  async hideReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.hideOwnReport(id, actor);
  }
}
