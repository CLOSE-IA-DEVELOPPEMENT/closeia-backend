import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Equipment } from './equipment.entity';

export interface ConfirmedStep {
  stepId: string;
  /** Copie : l'historique reste lisible si la fiche change. */
  title: string;
  confirmedAt: string;
}

export interface InterventionPhoto {
  id: string;
  storageKey: string;
  stepId: string | null;
  takenAt: string;
}

/** Passage d'un utilisateur sur un équipement. */
@Entity('equipment_interventions')
@Index('IDX_interventions_user', ['userId', 'startedAt'])
@Index('IDX_interventions_equipment', ['equipmentId', 'startedAt'])
export class EquipmentIntervention {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  equipmentId!: string;

  @ManyToOne(() => Equipment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'equipmentId' })
  equipment!: Relation<Equipment>;

  @Column({ type: 'varchar', length: 160 })
  equipmentName!: string;

  @Column({ type: 'uuid', nullable: true })
  userId!: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'userId' })
  user!: Relation<User> | null;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  confirmedSteps!: ConfirmedStep[];

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  photos!: InterventionPhoto[];

  @Column({ type: 'varchar', length: 2000, nullable: true })
  note!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  startedAt!: Date;

  /** Vide tant que l'intervention est en cours ; ensuite elle n'est plus modifiable. */
  @Column({ type: 'timestamptz', nullable: true })
  completedAt!: Date | null;
}
