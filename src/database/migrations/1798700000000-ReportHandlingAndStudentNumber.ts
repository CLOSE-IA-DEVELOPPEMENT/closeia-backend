import { MigrationInterface, QueryRunner } from 'typeorm';

// 1. Traitement d'un signalement : cause retenue, réponse à l'étudiant, qui et quand.
// 2. Modèle d'IA choisi par l'administrateur (une seule ligne).
// 3. Matricule des étudiants, unique dans un établissement ; le rôle « Élève » devient « Étudiant ».
export class ReportHandlingAndStudentNumber1798700000000 implements MigrationInterface {
  name = 'ReportHandlingAndStudentNumber1798700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      ADD COLUMN "reportCause" character varying(20),
      ADD COLUMN "reportReply" character varying(1000),
      ADD COLUMN "reportHandledAt" TIMESTAMP WITH TIME ZONE,
      ADD COLUMN "reportHandledBy" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      ADD CONSTRAINT "FK_conversation_messages_handled_by"
      FOREIGN KEY ("reportHandledBy") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE TABLE "ai_model_settings" (
        "id" smallint NOT NULL DEFAULT 1,
        "modelId" character varying(120) NOT NULL,
        "changedBy" uuid,
        "changedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_model_settings" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_ai_model_settings_single" CHECK ("id" = 1),
        CONSTRAINT "FK_ai_model_settings_user"
          FOREIGN KEY ("changedBy") REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query('ALTER TABLE "ai_model_settings" ENABLE ROW LEVEL SECURITY');
    await queryRunner.query(`ALTER TABLE "users" ADD COLUMN "matricule" character varying(30)`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_users_school_matricule"
      ON "users" ("schoolId", "matricule") WHERE "matricule" IS NOT NULL
    `);
    // Un nom ou une description déjà personnalisés ne sont pas touchés.
    await queryRunner.query(
      `UPDATE "roles" SET "name" = 'Étudiant' WHERE "code" = 'STUDENT' AND "name" = 'Élève'`,
    );
    await queryRunner.query(
      `UPDATE "roles" SET "description" = 'Étudiant d’un établissement.'
       WHERE "code" = 'STUDENT' AND "description" = 'Élève ou étudiant d’un établissement.'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "roles" SET "description" = 'Élève ou étudiant d’un établissement.'
       WHERE "code" = 'STUDENT' AND "description" = 'Étudiant d’un établissement.'`,
    );
    await queryRunner.query(
      `UPDATE "roles" SET "name" = 'Élève' WHERE "code" = 'STUDENT' AND "name" = 'Étudiant'`,
    );
    await queryRunner.query('DROP INDEX "uq_users_school_matricule"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "matricule"');
    await queryRunner.query('DROP TABLE "ai_model_settings"');
    await queryRunner.query(`
      ALTER TABLE "conversation_messages"
      DROP CONSTRAINT "FK_conversation_messages_handled_by",
      DROP COLUMN "reportHandledBy",
      DROP COLUMN "reportHandledAt",
      DROP COLUMN "reportReply",
      DROP COLUMN "reportCause"
    `);
  }
}
