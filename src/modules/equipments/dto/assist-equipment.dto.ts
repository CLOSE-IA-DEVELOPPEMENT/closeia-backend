import { IsIn, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import { CHAT_LANGUAGES, type ChatLanguage } from '../../conversations/chat-languages';

/** Il faut au moins une étape ou une question. */
export class AssistEquipmentDto {
  @IsOptional()
  @IsUUID()
  stepId?: string;

  @ValidateIf((dto: AssistEquipmentDto) => dto.question !== undefined || !dto.stepId)
  @IsString()
  @IsNotEmpty({ message: 'Choisissez une étape ou posez une question.' })
  @MaxLength(1000)
  question?: string;

  /** Absente : langue de la question. */
  @IsOptional()
  @IsIn(CHAT_LANGUAGES)
  language?: ChatLanguage;
}
