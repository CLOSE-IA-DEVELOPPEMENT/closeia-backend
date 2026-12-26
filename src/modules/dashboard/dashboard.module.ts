import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { School } from '../schools/entities/school.entity';
import { DocumentSource } from '../spaces/entities/document-source.entity';
import { DocumentSpace } from '../spaces/entities/document-space.entity';
import { User } from '../users/entities/user.entity';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, School, DocumentSpace, DocumentSource])],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
