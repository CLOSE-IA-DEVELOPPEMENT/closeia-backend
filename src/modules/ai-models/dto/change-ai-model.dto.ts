import { IsIn } from 'class-validator';
import { AI_MODELS } from '../ai-models.catalog';

export class ChangeAiModelDto {
  @IsIn(AI_MODELS.map((model) => model.id))
  modelId!: string;
}
