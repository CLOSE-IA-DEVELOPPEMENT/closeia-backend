import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './config/env.validation';
import { connectionFromEnv } from './config/database.config';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { SchoolsModule } from './modules/schools/schools.module';
import { EtablissementsModule } from './etablissements/etablissements.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsersModule } from './modules/users/users.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { StorageModule } from './storage/storage.module'; // <-- Ajouté
import { EurekaRegistrationService } from './eureka/eureka-registration.service';
import { GroupsModule } from './modules/groups/groups.module';
import { SpacesModule } from './modules/spaces/spaces.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { AiModelsModule } from './modules/ai-models/ai-models.module';
import { ReferencesModule } from './modules/references/references.module';
import { EquipmentsModule } from './modules/equipments/equipments.module';
import { ArModule } from './modules/ar/ar.module';
import { AntivirusModule } from './antivirus/antivirus.module';
import { AuditModule } from './modules/audit/audit.module';
import { SearchModule } from './modules/search/search.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    // Limite par minute et par adresse IP. Derrière le gateway, tous les téléphones partagent la même
    // adresse : 100 était trop bas, surtout pendant une synchronisation hors ligne (THROTTLE_LIMIT pour la changer).
    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT) || 600 },
    ]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...connectionFromEnv((key) => config.get<string | number>(key)),
        autoLoadEntities: true,
      }),
    }),
    StorageModule, // <-- Ajouté
    AntivirusModule,
    SchoolsModule,
    EtablissementsModule,
    RolesModule,
    UsersModule,
    DashboardModule,
    GroupsModule,
    SpacesModule,
    ConversationsModule,
    ReferencesModule,
    EquipmentsModule,
    AiModelsModule,
    SearchModule,
    ArModule,
    AuditModule,
    AuthModule,
    HealthModule,
  ],
  providers: [
    EurekaRegistrationService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
