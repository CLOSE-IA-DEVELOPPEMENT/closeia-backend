import { Transform } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsDateString, IsOptional, IsString, IsUUID, MaxLength,
} from 'class-validator';

const parseArray = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed;
  } catch {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
};

export class SourceMetadataDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  author?: string;

  @IsOptional()
  @IsDateString()
  documentDate?: string;

  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @IsUUID('4', { each: true })
  groupIds?: string[];

  /** Classes destinataires (ex. « 3e A »). */
  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  classNames?: string[];

  /** Codes des rôles destinataires (ex. STUDENT). */
  @IsOptional()
  @Transform(parseArray)
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  roleCodes?: string[];
}
