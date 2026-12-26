import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { DocumentSpace } from '../../spaces/entities/document-space.entity';
import { ConversationMessage } from './conversation-message.entity';

@Entity('conversations')
@Index('idx_conversations_user_updated', ['userId', 'updatedAt'])
export class Conversation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: Relation<User>;

  @Column({ type: 'uuid', nullable: true })
  spaceId!: string | null;

  @ManyToOne(() => DocumentSpace, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'spaceId' })
  space!: Relation<DocumentSpace> | null;

  @Column({ type: 'varchar', length: 160, default: 'Nouvelle conversation' })
  title!: string;

  @OneToMany(() => ConversationMessage, (message) => message.conversation)
  messages!: Relation<ConversationMessage>[];

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
