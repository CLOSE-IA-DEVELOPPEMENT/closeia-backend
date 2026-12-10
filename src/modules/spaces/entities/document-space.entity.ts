import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne,
  OneToMany, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { User } from '../../users/entities/user.entity';
import { DocumentSource } from './document-source.entity';

export enum SpacePrivacy {
  PRIVATE = 'PRIVATE',
  SCHOOL = 'SCHOOL',
  GROUPS = 'GROUPS',
}

@Entity('document_spaces')
@Index('uq_document_space_school_name', ['schoolId', 'name'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class DocumentSpace {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid' }) schoolId!: string;
  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: Relation<School>;

  @Column({ type: 'varchar', length: 160 }) name!: string;
  @Column({ type: 'text', nullable: true }) description!: string | null;
  @Column({ type: 'varchar', length: 10, default: 'fr' }) language!: string;
  @Column({ type: 'varchar', length: 16, default: SpacePrivacy.PRIVATE }) privacy!: SpacePrivacy;
  @Column({ type: 'uuid' }) createdBy!: string;
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdBy' })
  creator!: Relation<User>;
  @Column({ type: 'timestamptz', nullable: true }) deletedAt!: Date | null;
  @OneToMany(() => DocumentSource, (source) => source.space)
  sources!: Relation<DocumentSource>[];

  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date;
}
