import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Jeton « Expo push » d'un téléphone : sert à envoyer une notification même application fermée.
@Entity('push_tokens')
@Index('IDX_push_tokens_user', ['userId'])
export class PushToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 200, unique: true })
  token!: string;

  @Column({ type: 'varchar', length: 10, default: 'android' })
  platform!: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
