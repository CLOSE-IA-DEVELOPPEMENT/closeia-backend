import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../../storage/storage.module';
import { DocumentGroup } from '../groups/entities/document-group.entity';
import { School } from '../schools/entities/school.entity';
import { User } from '../users/entities/user.entity';
import { DocumentSource } from './entities/document-source.entity';
import { DocumentSpace } from './entities/document-space.entity';
import { SpacesController } from './spaces.controller';
import { SpacesService } from './spaces.service';
import { RagModule } from '../../rag/rag.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([DocumentSpace, DocumentSource, DocumentGroup, School, User]),
    StorageModule,
    RagModule,
    NotificationsModule,
  ],
  controllers: [SpacesController],
  providers: [SpacesService],
  exports: [SpacesService],
})
export class SpacesModule {}
