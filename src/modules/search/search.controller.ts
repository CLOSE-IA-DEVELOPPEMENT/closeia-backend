import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { SearchQueryDto } from './dto/search-query.dto';
import { SearchService } from './search.service';

@Controller('search')
@Permissions('spaces.read')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  // GET /api/search?q=...&spaceId=...&limit=...
  // Les droits sont contrôlés ici : le mobile ne filtre rien.
  @Get()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  find(@Query() query: SearchQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.search.search(query, actor);
  }
}
