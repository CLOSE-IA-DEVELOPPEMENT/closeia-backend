import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Modèle de réponse choisi par l'administrateur plateforme. Une seule ligne (id = 1). */
@Entity('ai_model_settings')
export class AiModelSetting {
  @PrimaryColumn({ type: 'smallint', default: 1 })
  id!: number;

  @Column({ type: 'varchar', length: 120 })
  modelId!: string;

  @Column({ type: 'uuid', nullable: true })
  changedBy!: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  changedAt!: Date;
}
