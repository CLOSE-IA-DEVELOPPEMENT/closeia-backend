import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export const REPORT_REASONS = [
  'incorrect',
  'bad_source',
  'incomplete',
  'off_topic',
  'inappropriate',
  'other',
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

// Corps facultatif : une ancienne version de l'application envoie un signalement sans motif.
export class ReportMessageDto {
  @IsOptional()
  @IsIn(REPORT_REASONS)
  reason?: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  comment?: string;
}
