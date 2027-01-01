import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Colonnes facultatives uniquement : l'ancienne version du serveur continue de fonctionner. */
export class AlertsMetricsAndActiveSchool1799000000000 implements MigrationInterface {
  name = 'AlertsMetricsAndActiveSchool1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN "link" character varying(300)`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_sources" ADD COLUMN "statusDetail" character varying(300)`,
    );
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      ADD COLUMN "responseMs" integer,
      ADD COLUMN "inputTokens" integer,
      ADD COLUMN "outputTokens" integer
    `);
    await queryRunner.query(`
      ALTER TABLE "auth_sessions"
      ADD COLUMN "activeSchoolId" uuid,
      ADD CONSTRAINT "FK_auth_sessions_active_school"
        FOREIGN KEY ("activeSchoolId") REFERENCES "schools"("id") ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "auth_sessions"
      DROP CONSTRAINT "FK_auth_sessions_active_school",
      DROP COLUMN "activeSchoolId"
    `);
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      DROP COLUMN "responseMs",
      DROP COLUMN "inputTokens",
      DROP COLUMN "outputTokens"
    `);
    await queryRunner.query(`ALTER TABLE "document_sources" DROP COLUMN "statusDetail"`);
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN "link"`);
  }
}
