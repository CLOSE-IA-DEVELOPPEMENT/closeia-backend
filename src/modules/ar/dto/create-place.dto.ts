import { IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class CreatePlaceDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{2,40}$/, { message: 'Le code ne peut contenir que des lettres, chiffres, - et _.' })
  code!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsNumber()
  @Min(-100000)
  @Max(100000)
  x!: number;

  @IsNumber()
  @Min(-100000)
  @Max(100000)
  y!: number;

  @IsOptional()
  @IsInt()
  @Min(-10)
  @Max(100)
  floor?: number;
}
