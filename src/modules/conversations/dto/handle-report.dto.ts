import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Cause retenue par l'administrateur. Seule « model » compte dans le critère de changement de modèle. */
export const REPORT_CAUSES = [
  'document',
  'missing',
  'retrieval',
  'model',
  'unfounded',
] as const;
export type ReportCause = (typeof REPORT_CAUSES)[number];

export class HandleReportDto {
  @IsIn(REPORT_CAUSES)
  cause!: ReportCause;

  /** Message lu par l'étudiant dans l'application. */
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'Écrivez une réponse pour l’étudiant.' })
  @MaxLength(1000)
  reply!: string;
}
