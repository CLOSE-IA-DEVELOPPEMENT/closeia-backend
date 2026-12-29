import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );

export class EquipmentStepDto {
  /** À renvoyer lors d'une modification, pour garder la même étape. */
  @IsOptional()
  @IsUUID()
  id?: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  title!: string;

  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(600)
  instruction!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  warning?: string | null;

  @IsOptional()
  @IsUUID()
  sourceKey?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number | null;
}

export class CreateEquipmentDto {
  @Trim()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(160)
  location?: string | null;

  /** « sourceKey » des documents de l'espace. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  sourceKeys?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => EquipmentStepDto)
  steps?: EquipmentStepDto[];
}

export class UpdateEquipmentDto extends PartialType(CreateEquipmentDto) {}
