import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationMessage } from '../conversations/entities/conversation-message.entity';
import { AiModelsController } from './ai-models.controller';
import { AiModelsService } from './ai-models.service';
import { AiModelSetting } from './entities/ai-model-setting.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AiModelSetting, ConversationMessage])],
  controllers: [AiModelsController],
  providers: [AiModelsService],
  exports: [AiModelsService],
})
export class AiModelsModule {}
