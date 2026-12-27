import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ConversationsService } from './conversations.service';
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
