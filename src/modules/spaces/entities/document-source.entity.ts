import {
  Column, CreateDateColumn, Entity, Index, JoinColumn, JoinTable, ManyToMany,
  ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { DocumentGroup } from '../../groups/entities/document-group.entity';
import { User } from '../../users/entities/user.entity';
import { DocumentSpace } from './document-space.entity';

export enum SourceStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  AVAILABLE = 'AVAILABLE',
  ERROR = 'ERROR',
}

@Entity('document_sources')
@Index('uq_document_source_version', ['sourceKey', 'version'], { unique: true })
@Index('idx_document_source_current', ['spaceId', 'isCurrent', 'deletedAt'])
export class DocumentSource {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'uuid' }) sourceKey!: string;
  @Column({ type: 'int' }) version!: number;
  @Column({ type: 'boolean', default: true }) isCurrent!: boolean;
  @Column({ type: 'uuid' }) spaceId!: string;
  @ManyToOne(() => DocumentSpace, (space) => space.sources, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'spaceId' })
  space!: Relation<DocumentSpace>;

  @Column({ type: 'varchar', length: 200 }) title!: string;
  @Column({ type: 'varchar', length: 200, nullable: true }) author!: string | null;
  @Column({ type: 'date', nullable: true }) documentDate!: string | null;
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" }) tags!: string[];
  @Column({ type: 'varchar', length: 20, default: SourceStatus.PENDING }) status!: SourceStatus;
  /** Raison de l'échec, si le statut est ERROR. */
  @Column({ type: 'varchar', length: 300, nullable: true }) statusDetail!: string | null;
  @Column({ type: 'varchar', length: 500 }) originalName!: string;
  @Column({ type: 'varchar', length: 255 }) storageKey!: string;
  @Column({ type: 'varchar', length: 100 }) mimeType!: string;
  @Column({ type: 'bigint' }) sizeBytes!: string;
  @Column({ type: 'uuid' }) uploadedBy!: string;
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploadedBy' })
  uploader!: Relation<User>;
  @ManyToMany(() => DocumentGroup)
  @JoinTable({
    name: 'document_source_groups',
    joinColumn: { name: 'sourceId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'groupId', referencedColumnName: 'id' },
  })
  groups!: Relation<DocumentGroup>[];
  /** Classes et rôles destinataires. Avec les groupes : un seul critère rempli suffit. */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" }) classNames!: string[];
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" }) roleCodes!: string[];
  @Column({ type: 'timestamptz', nullable: true }) deletedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date;
}
