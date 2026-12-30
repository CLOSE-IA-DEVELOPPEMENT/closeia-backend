import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CHAT_LANGUAGES, type ChatLanguage } from '../chat-languages';

export class CreateMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  question!: string;

  // Langue de la réponse choisie dans l'application. Absente : langue de la question.
  @IsOptional()
  @IsIn(CHAT_LANGUAGES)
  language?: ChatLanguage;

  // Identifiant généré par l'application pour une question mise en attente hors ligne.
  // Si la même question arrive deux fois (coupure réseau pendant l'envoi), elle n'est traitée qu'une fois.
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/)
  clientMessageId?: string;
}
