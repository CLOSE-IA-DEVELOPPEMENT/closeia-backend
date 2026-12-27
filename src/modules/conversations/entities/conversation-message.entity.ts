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
import { Conversation } from './conversation.entity';

export type ConversationMessageRole = 'user' | 'assistant';
export type ConversationMessageStatus = 'done' | 'insufficient';
export type ChatReference = {
  id: string;
  marker: number;
  documentId: string;
  spaceId: string;
  spaceName?: string | null;
  documentName: string;
  version: string;
  kind: 'pdf' | 'image';
  page: number | null;
  excerpt: string;
};

@Entity('conversation_messages')
@Index('idx_conversation_messages_order', ['conversationId', 'createdAt', 'id'])
@Index('idx_conversation_messages_saved', ['saved', 'createdAt'])
export class ConversationMessage {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  conversationId!: string;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversationId' })
  conversation!: Relation<Conversation>;

  @Column({ type: 'varchar', length: 12 })
  role!: ConversationMessageRole;

  @Column({ type: 'varchar', length: 16, default: 'done' })
  status!: ConversationMessageStatus;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  modelProvider!: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  modelName!: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  references!: ChatReference[];

  @Column({ type: 'boolean', default: false })
  saved!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  reportedAt!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
