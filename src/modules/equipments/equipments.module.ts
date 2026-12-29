import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagModule } from '../../rag/rag.module';
import { SpacesModule } from '../spaces/spaces.module';
import { Equipment } from './entities/equipment.entity';
import { EquipmentAssistService } from './equipment-assist.service';
import { EquipmentsController } from './equipments.controller';
import { EquipmentsService } from './equipments.service';

@Module({
  imports: [TypeOrmModule.forFeature([Equipment]), SpacesModule, RagModule],
  controllers: [EquipmentsController],
  providers: [EquipmentsService, EquipmentAssistService],
})
export class EquipmentsModule {}
