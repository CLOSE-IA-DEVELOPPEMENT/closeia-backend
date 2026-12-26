import { Module } from '@nestjs/common';
import { SpacesModule } from '../spaces/spaces.module';
import { ReferencesController } from './references.controller';
import { ReferencesService } from './references.service';

@Module({
  imports: [SpacesModule],
  controllers: [ReferencesController],
  providers: [ReferencesService],
})
export class ReferencesModule {}
