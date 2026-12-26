import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatConversations1798300000000 implements MigrationInterface {
  name = 'CreateChatConversations1798300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "conversations" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "userId" uuid NOT NULL,
        "spaceId" uuid,
        "title" character varying(160) NOT NULL DEFAULT 'Nouvelle conversation',
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_conversations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_conversations_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_conversations_space" FOREIGN KEY ("spaceId")
          REFERENCES "document_spaces"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_conversations_user_updated"
      ON "conversations" ("userId", "updatedAt" DESC, "id" DESC)
    `);
    await queryRunner.query(`
      CREATE TABLE "conversation_messages" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "conversationId" uuid NOT NULL,
        "role" character varying(12) NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'done',
        "content" text NOT NULL,
        "references" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "saved" boolean NOT NULL DEFAULT false,
        "reportedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_conversation_messages" PRIMARY KEY ("id"),
        CONSTRAINT "FK_conversation_messages_conversation" FOREIGN KEY ("conversationId")
          REFERENCES "conversations"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_conversation_messages_role" CHECK ("role" IN ('user', 'assistant')),
        CONSTRAINT "CHK_conversation_messages_status" CHECK ("status" IN ('done', 'insufficient'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_conversation_messages_order"
      ON "conversation_messages" ("conversationId", "createdAt", "id")
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_conversation_messages_saved"
      ON "conversation_messages" ("saved", "createdAt" DESC)
      WHERE "saved" = true AND "role" = 'assistant'
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "conversation_messages"`);
    await queryRunner.query(`DROP TABLE "conversations"`);
  }
}
