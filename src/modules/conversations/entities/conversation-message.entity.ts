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
@Index('uq_conversation_messages_client_id', ['conversationId', 'clientMessageId'], {
  unique: true,
  where: '"clientMessageId" IS NOT NULL',
})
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

  // Mesures de la réponse, pour le tableau de bord. Absentes des anciens messages.
  @Column({ type: 'int', nullable: true })
  responseMs!: number | null;

  @Column({ type: 'int', nullable: true })
  inputTokens!: number | null;

  @Column({ type: 'int', nullable: true })
  outputTokens!: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  references!: ChatReference[];

  @Column({ type: 'boolean', default: false })
  saved!: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  reportedAt!: Date | null;

  // Motif et commentaire choisis par l'utilisateur au moment du signalement.
  @Column({ type: 'varchar', length: 32, nullable: true })
  reportReason!: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  reportComment!: string | null;

  // Traitement par l'administration : cause retenue, réponse à l'étudiant, qui et quand.
  @Column({ type: 'varchar', length: 20, nullable: true })
  reportCause!: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  reportReply!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reportHandledAt!: Date | null;

  @Column({ type: 'uuid', nullable: true })
  reportHandledBy!: string | null;

  // Retiré par l'étudiant de « Mes signalements » ; toujours visible par l'administration.
  @Column({ type: 'timestamptz', nullable: true })
  reportHiddenAt!: Date | null;

  // Identifiant d'une question envoyée par le téléphone (évite un doublon si elle est renvoyée).
  @Column({ type: 'varchar', length: 64, nullable: true })
  clientMessageId!: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
