import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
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
}
