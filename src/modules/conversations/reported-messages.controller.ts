import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ConversationsService } from './conversations.service';
import { HandleReportDto } from './dto/handle-report.dto';
import { ReportedMessagesQueryDto } from './dto/reported-messages-query.dto';

@Controller('admin/conversations')
@Permissions('conversations.read')
export class ReportedMessagesController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get('reports')
  listReports(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: ReportedMessagesQueryDto,
  ) {
    return this.conversations.listReportedMessages(actor, query);
  }

  @Patch('reports/:id')
  @Permissions('conversations.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async handleReport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandleReportDto,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.handleReport(id, actor, dto);
  }

  @Delete('reports/:id')
  @Permissions('conversations.write')
  @HttpCode(HttpStatus.NO_CONTENT)
  async dismissReport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ): Promise<void> {
    await this.conversations.dismissReport(id, actor);
  }
}
