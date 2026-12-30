import { Module } from '@nestjs/common';
import { RagModule } from '../../rag/rag.module';
import { SpacesModule } from '../spaces/spaces.module';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

@Module({
  imports: [SpacesModule, RagModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
