import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

export class QueryInterventionsDto {
  /** Avec « spaces.write » : interventions de tout le monde sur cet équipement. */
  @IsOptional()
  @IsUUID()
  equipmentId?: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class AddPhotoDto {
  @IsOptional()
  @IsUUID()
  stepId?: string;
}

export class CompleteInterventionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
