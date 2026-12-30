import { Body, Controller, Get, Put } from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { AiModelsService } from './ai-models.service';
import { ChangeAiModelDto } from './dto/change-ai-model.dto';

@Controller('admin/ai-models')
@Permissions('conversations.read')
export class AiModelsController {
  constructor(private readonly models: AiModelsService) {}

  @Get()
  overview(@CurrentUser() actor: AuthenticatedUser) {
    return this.models.overview(actor);
  }

  @Put('current')
  @Permissions('conversations.write')
  change(@Body() dto: ChangeAiModelDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.models.change(dto.modelId, actor);
  }
}
