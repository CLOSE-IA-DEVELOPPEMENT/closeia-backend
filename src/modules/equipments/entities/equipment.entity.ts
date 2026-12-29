import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { DocumentSpace } from '../../spaces/entities/document-space.entity';

/** Consigne affichée par-dessus la caméra. */
export interface EquipmentStep {
  id: string;
  title: string;
  instruction: string;
  warning: string | null;
  /** Preuve : un des documents de la fiche (sourceKey, commun à toutes ses versions) et sa page. */
  sourceKey: string | null;
  page: number | null;
}

/** Objet réel (machine, panneau…) reconnu par l'assistance AR. */
@Entity('equipments')
@Index('IDX_equipments_space', ['spaceId'])
export class Equipment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  spaceId!: string;

  @ManyToOne(() => DocumentSpace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'spaceId' })
  space!: Relation<DocumentSpace>;

  @Column({ type: 'varchar', length: 160 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description!: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  location!: string | null;

  /** Documents liés. La fiche suit toujours leur version actuelle. */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  sourceKeys!: string[];

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  steps!: EquipmentStep[];

  @Column({ type: 'uuid', nullable: true })
  createdBy!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  deletedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
