import { MigrationInterface, QueryRunner } from 'typeorm';

// 1. Motif et commentaire d'un signalement (écran « Signaler cette réponse » du mobile).
// 2. Identifiant envoyé par le téléphone pour une question : si la connexion coupe pendant
//    l'envoi et que la question est renvoyée, le serveur ne la traite qu'une fois.
export class AddReportDetailsAndClientMessageId1798500000000 implements MigrationInterface {
  name = 'AddReportDetailsAndClientMessageId1798500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      ADD COLUMN IF NOT EXISTS "reportReason" character varying(32),
      ADD COLUMN IF NOT EXISTS "reportComment" character varying(300),
      ADD COLUMN IF NOT EXISTS "clientMessageId" character varying(64)
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_conversation_messages_client_id"
      ON "conversation_messages" ("conversationId", "clientMessageId")
      WHERE "clientMessageId" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "uq_conversation_messages_client_id"`);
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      DROP COLUMN IF EXISTS "clientMessageId",
      DROP COLUMN IF EXISTS "reportComment",
      DROP COLUMN IF EXISTS "reportReason"
    `);
  }
}
