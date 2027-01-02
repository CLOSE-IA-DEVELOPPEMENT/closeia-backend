import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

// Un lieu de l'établissement pour la réalité augmentée (salle, bureau, entrée…).
// x = mètres vers l'est, y = mètres vers le nord, depuis un point d'origine choisi par l'établissement.
@Entity('ar_places')
@Unique('UQ_ar_places_school_code', ['schoolId', 'code'])
export class ArPlace {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  schoolId!: string;

  // Valeur écrite dans le QR code collé sur place : closeia://place/<code>
  @Column({ type: 'varchar', length: 40 })
  code!: string;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'text', default: '' })
  description!: string;

  @Column({ type: 'double precision' })
  x!: number;

  @Column({ type: 'double precision' })
  y!: number;

  @Column({ type: 'int', default: 0 })
  floor!: number;

  // Taille de la salle en mètres (est-ouest et nord-sud), pour la dessiner sur la carte du portail.
  @Column({ type: 'double precision', nullable: true })
  width!: number | null;

  @Column({ type: 'double precision', nullable: true })
  depth!: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
