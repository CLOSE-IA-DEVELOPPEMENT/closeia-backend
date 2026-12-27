import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReportedChatModelMetadata1798360000000 implements MigrationInterface {
  name = 'AddReportedChatModelMetadata1798360000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      ADD COLUMN "modelProvider" character varying(32),
      ADD COLUMN "modelName" character varying(120)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_conversation_messages_reported"
      ON "conversation_messages" ("reportedAt" DESC, "id" DESC)
      WHERE "reportedAt" IS NOT NULL AND "role" = 'assistant'
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_users_school_id"
      ON "users" ("schoolId")
      WHERE "schoolId" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "idx_users_school_id"`);
    await queryRunner.query(`DROP INDEX "idx_conversation_messages_reported"`);
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      DROP COLUMN "modelProvider",
      DROP COLUMN "modelName"
    `);
  }
}
