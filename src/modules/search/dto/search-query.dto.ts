import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SearchQueryDto {
  // Texte cherché (au moins 2 caractères, comme sur le mobile).
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  q!: string;

  // Limite la recherche à un espace. Absent : tous les espaces que l'utilisateur peut lire.
  @IsOptional()
  @IsUUID()
  spaceId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  // Réservé : le moteur actuel ne pagine pas au-delà de 20 résultats. Accepté pour que
  // l'application puisse déjà l'envoyer sans erreur.
  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}
