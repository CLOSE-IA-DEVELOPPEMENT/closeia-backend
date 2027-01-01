import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagModule } from '../../rag/rag.module';
import { ArController } from './ar.controller';
import { ArService } from './ar.service';
import { ArPlace } from './entities/ar-place.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ArPlace]), RagModule],
  controllers: [ArController],
  providers: [ArService],
})
export class ArModule {}
