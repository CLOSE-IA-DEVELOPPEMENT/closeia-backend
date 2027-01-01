import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../../storage/storage.module';
import { RagModule } from '../../rag/rag.module';
import { AiModelsModule } from '../ai-models/ai-models.module';
import { SpacesModule } from '../spaces/spaces.module';
import { EquipmentIntervention } from './entities/equipment-intervention.entity';
import { Equipment } from './entities/equipment.entity';
import { EquipmentAssistService } from './equipment-assist.service';
import { EquipmentsController } from './equipments.controller';
import { EquipmentsService } from './equipments.service';
import { InterventionsController } from './interventions.controller';
import { InterventionsService } from './interventions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Equipment, EquipmentIntervention]),
    AiModelsModule,
    SpacesModule,
    RagModule,
    StorageModule,
  ],
  controllers: [EquipmentsController, InterventionsController],
  providers: [EquipmentsService, EquipmentAssistService, InterventionsService],
})
export class EquipmentsModule {}
