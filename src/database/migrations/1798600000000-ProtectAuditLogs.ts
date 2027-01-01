import { MigrationInterface, QueryRunner } from 'typeorm';

/** Non-répudiation : traces signées et enchaînées, table en ajout seul. */
export class ProtectAuditLogs1798600000000 implements MigrationInterface {
  name = 'ProtectAuditLogs1798600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "audit_logs"
        ADD "sequence" integer,
        ADD "previousHash" character varying(64),
        ADD "hash" character varying(64)
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_audit_logs_sequence" ON "audit_logs" ("sequence")`,
    );
    await queryRunner.query(`
      CREATE FUNCTION "audit_logs_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'audit_logs est en ajout seul : % interdit', TG_OP;
      END;
      $$
    `);
    await queryRunner.query(`
      CREATE TRIGGER "TRG_audit_logs_append_only"
      BEFORE UPDATE OR DELETE OR TRUNCATE ON "audit_logs"
      FOR EACH STATEMENT EXECUTE FUNCTION "audit_logs_append_only"()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER "TRG_audit_logs_append_only" ON "audit_logs"`);
    await queryRunner.query(`DROP FUNCTION "audit_logs_append_only"()`);
    await queryRunner.query(`DROP INDEX "UQ_audit_logs_sequence"`);
    await queryRunner.query(`
      ALTER TABLE "audit_logs" DROP "hash", DROP "previousHash", DROP "sequence"
    `);
  }
}
