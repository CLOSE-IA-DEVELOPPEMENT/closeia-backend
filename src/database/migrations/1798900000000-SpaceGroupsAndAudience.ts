import { MigrationInterface, QueryRunner } from 'typeorm';

// 1. Un espace « Groupes » appartient à des groupes précis.
// 2. Une source peut aussi être destinée à des classes ou à des rôles.
export class SpaceGroupsAndAudience1798900000000 implements MigrationInterface {
  name = 'SpaceGroupsAndAudience1798900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "document_space_groups" (
        "spaceId" uuid NOT NULL,
        "groupId" uuid NOT NULL,
        CONSTRAINT "PK_document_space_groups" PRIMARY KEY ("spaceId", "groupId"),
        CONSTRAINT "FK_document_space_groups_space"
          FOREIGN KEY ("spaceId") REFERENCES "document_spaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_document_space_groups_group"
          FOREIGN KEY ("groupId") REFERENCES "document_groups"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_document_space_groups_group" ON "document_space_groups" ("groupId")',
    );
    await queryRunner.query('ALTER TABLE "document_space_groups" ENABLE ROW LEVEL SECURITY');
    // Espaces « Groupes » existants : ils appartiennent aux groupes de leurs sources.
    await queryRunner.query(`
      INSERT INTO "document_space_groups" ("spaceId", "groupId")
      SELECT DISTINCT source."spaceId", source_group."groupId"
      FROM "document_source_groups" source_group
      INNER JOIN "document_sources" source ON source."id" = source_group."sourceId"
      INNER JOIN "document_spaces" space ON space."id" = source."spaceId"
      WHERE space."privacy" = 'GROUPS' AND source."deletedAt" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "document_sources"
      ADD COLUMN "classNames" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN "roleCodes" jsonb NOT NULL DEFAULT '[]'::jsonb
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "document_sources" DROP COLUMN "roleCodes", DROP COLUMN "classNames"',
    );
    await queryRunner.query('DROP TABLE "document_space_groups"');
  }
}
