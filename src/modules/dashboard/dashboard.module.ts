import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationMessage } from '../conversations/entities/conversation-message.entity';
import { School } from '../schools/entities/school.entity';
import { DocumentSource } from '../spaces/entities/document-source.entity';
import { DocumentSpace } from '../spaces/entities/document-space.entity';
import { User } from '../users/entities/user.entity';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, School, DocumentSpace, DocumentSource, ConversationMessage])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
