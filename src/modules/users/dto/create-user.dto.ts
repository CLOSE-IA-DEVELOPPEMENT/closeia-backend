import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { LanguageSection } from '../entities/user.entity';

export class CreateUserDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

  @IsOptional()
  @IsUUID()
  schoolId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  roleCode!: string;

  @ValidateIf((dto: CreateUserDto) => dto.password !== undefined)
  @IsString()
  @MinLength(12, {
    message:
      'Le mot de passe administrateur doit contenir au moins 12 caractères.',
  })
  @MaxLength(128)
  password?: string;

  /** Obligatoire pour un étudiant, refusé pour les autres rôles. Unique dans l'établissement. */
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @MaxLength(30)
  matricule?: string;

  /** Obligatoire pour un étudiant, refusée pour les autres rôles. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(50)
  className?: string;

  @IsOptional()
  @IsEnum(LanguageSection)
  languageSection?: LanguageSection;
}
