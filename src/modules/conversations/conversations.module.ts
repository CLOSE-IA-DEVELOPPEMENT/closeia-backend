import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagModule } from '../../rag/rag.module';
import { AiModelsModule } from '../ai-models/ai-models.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SpacesModule } from '../spaces/spaces.module';
import { ConversationMessage } from './entities/conversation-message.entity';
import { Conversation } from './entities/conversation.entity';
import { ConversationsService } from './conversations.service';
import { ConversationsController } from './conversations.controller';
import { MessagesController } from './messages.controller';
import { ReportedMessagesController } from './reported-messages.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, ConversationMessage]),
    SpacesModule,
    RagModule,
    AiModelsModule,
    NotificationsModule,
  ],
  controllers: [
    ConversationsController,
    MessagesController,
    ReportedMessagesController,
  ],
  providers: [ConversationsService],
  exports: [ConversationsService],
})
export class ConversationsModule {}
