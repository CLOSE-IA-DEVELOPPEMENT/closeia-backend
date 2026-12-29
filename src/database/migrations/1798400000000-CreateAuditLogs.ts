import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAuditLogs1798400000000 implements MigrationInterface {
  name = 'CreateAuditLogs1798400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "audit_logs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "actorId" uuid,
        "actorEmail" character varying(254),
        "schoolId" uuid,
        "action" character varying(60) NOT NULL,
        "resourceType" character varying(40) NOT NULL,
        "resourceId" character varying(64),
        "resourceLabel" character varying(200),
        "outcome" character varying(10) NOT NULL,
        "statusCode" smallint NOT NULL,
        "fields" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "ip" character varying(45),
        "userAgent" character varying(255),
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audit_logs" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_audit_logs_outcome" CHECK ("outcome" IN ('SUCCESS', 'FAILURE'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_created" ON "audit_logs" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_school_created" ON "audit_logs" ("schoolId", "createdAt")`,
    );
    await queryRunner.query('ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "audit_logs"`);
  }
}
