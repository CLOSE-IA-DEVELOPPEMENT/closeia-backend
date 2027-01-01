import { Controller, Get, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Permission } from '../roles/roles.constants';
import { AuditService } from './audit.service';
import { QueryAuditDto } from './dto/query-audit.dto';

/** Lecture seule : aucune route ne permet de créer, modifier ou effacer une trace. */
@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
@Permissions(Permission.AuditRead)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  findAll(@CurrentUser() actor: AuthenticatedUser, @Query() query: QueryAuditDto) {
    return this.audit.findAll(actor, query);
  }

  @Get('export')
  async export(
    @CurrentUser() actor: AuthenticatedUser,
    @Query() query: QueryAuditDto,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.audit.exportExcel(actor, query), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="journal-audit-closeia.xlsx"',
    });
  }

  @Get('integrity')
  verifyIntegrity(@CurrentUser() actor: AuthenticatedUser) {
    return this.audit.verifyIntegrity(actor);
  }
}
