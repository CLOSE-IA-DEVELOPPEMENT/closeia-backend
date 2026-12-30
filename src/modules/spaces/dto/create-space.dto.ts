import { ArrayMaxSize, IsArray, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { SpacePrivacy } from '../entities/document-space.entity';

export class CreateSpaceDto {
  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @IsOptional()
  @IsEnum(SpacePrivacy)
  privacy?: SpacePrivacy;

  /** Groupes auxquels appartient l'espace : obligatoires si privacy = GROUPS. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  groupIds?: string[];
}
