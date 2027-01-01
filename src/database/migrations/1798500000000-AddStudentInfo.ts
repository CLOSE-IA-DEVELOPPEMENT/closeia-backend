import { MigrationInterface, QueryRunner } from 'typeorm';

/** Classe et section linguistique des élèves. Les comptes existants gardent des valeurs vides. */
export class AddStudentInfo1798500000000 implements MigrationInterface {
  name = 'AddStudentInfo1798500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "users_languagesection_enum" AS ENUM ('FRANCOPHONE', 'ANGLOPHONE')`,
    );
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN "className" character varying(50),
      ADD COLUMN "languageSection" "users_languagesection_enum"
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN "className",
      DROP COLUMN "languageSection"
    `);
    await queryRunner.query(`DROP TYPE "users_languagesection_enum"`);
  }
}
