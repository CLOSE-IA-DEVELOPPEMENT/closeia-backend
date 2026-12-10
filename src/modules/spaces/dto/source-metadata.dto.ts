import { Transform } from 'class-transformer';
import {
  IsArray, IsDateString, IsOptional, IsString, IsUUID, MaxLength,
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
}
