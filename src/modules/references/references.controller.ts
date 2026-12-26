import { Controller, Get, Param } from '@nestjs/common';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { ReferencesService } from './references.service';

@Controller('references')
@Permissions('chat.use')
export class ReferencesController {
  constructor(private readonly references: ReferencesService) {}

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.references.findOne(id, actor);
  }
}
