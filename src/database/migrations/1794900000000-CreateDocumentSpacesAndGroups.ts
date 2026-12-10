import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDocumentSpacesAndGroups1794900000000 implements MigrationInterface {
  name = 'CreateDocumentSpacesAndGroups1794900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "document_groups" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "schoolId" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "description" text,
        "isActive" boolean NOT NULL DEFAULT true,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_document_groups" PRIMARY KEY ("id"),
        CONSTRAINT "FK_document_groups_school" FOREIGN KEY ("schoolId")
          REFERENCES "schools"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_document_group_school_name"
      ON "document_groups" ("schoolId", "name")
      WHERE "isActive" = true
    `);
    await queryRunner.query(`
      CREATE TABLE "document_group_members" (
        "groupId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        CONSTRAINT "PK_document_group_members" PRIMARY KEY ("groupId", "userId"),
        CONSTRAINT "FK_document_group_members_group" FOREIGN KEY ("groupId")
          REFERENCES "document_groups"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_document_group_members_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_document_group_members_user"
      ON "document_group_members" ("userId")
    `);
    await queryRunner.query(`
      CREATE TABLE "document_spaces" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "schoolId" uuid NOT NULL,
        "name" character varying(160) NOT NULL,
        "description" text,
        "language" character varying(10) NOT NULL DEFAULT 'fr',
        "privacy" character varying(16) NOT NULL DEFAULT 'PRIVATE',
        "createdBy" uuid NOT NULL,
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_document_spaces" PRIMARY KEY ("id"),
        CONSTRAINT "FK_document_spaces_school" FOREIGN KEY ("schoolId")
          REFERENCES "schools"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_document_spaces_creator" FOREIGN KEY ("createdBy")
          REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_document_spaces_privacy"
          CHECK ("privacy" IN ('PRIVATE', 'SCHOOL', 'GROUPS'))
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_document_space_school_name"
      ON "document_spaces" ("schoolId", "name")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE TABLE "document_sources" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "sourceKey" uuid NOT NULL,
        "version" integer NOT NULL,
        "isCurrent" boolean NOT NULL DEFAULT true,
        "spaceId" uuid NOT NULL,
        "title" character varying(200) NOT NULL,
        "author" character varying(200),
        "documentDate" date,
        "tags" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "originalName" character varying(500) NOT NULL,
        "storageKey" character varying(255) NOT NULL,
        "mimeType" character varying(100) NOT NULL,
        "sizeBytes" bigint NOT NULL,
        "uploadedBy" uuid NOT NULL,
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_document_sources" PRIMARY KEY ("id"),
        CONSTRAINT "FK_document_sources_space" FOREIGN KEY ("spaceId")
          REFERENCES "document_spaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_document_sources_uploader" FOREIGN KEY ("uploadedBy")
          REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "uq_document_source_version" UNIQUE ("sourceKey", "version"),
        CONSTRAINT "CHK_document_sources_version" CHECK ("version" > 0),
        CONSTRAINT "CHK_document_sources_status"
          CHECK ("status" IN ('PENDING', 'PROCESSING', 'AVAILABLE', 'ERROR'))
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_document_source_current"
      ON "document_sources" ("spaceId", "isCurrent", "deletedAt")
    `);
    await queryRunner.query(`
      CREATE TABLE "document_source_groups" (
        "sourceId" uuid NOT NULL,
        "groupId" uuid NOT NULL,
        CONSTRAINT "PK_document_source_groups" PRIMARY KEY ("sourceId", "groupId"),
        CONSTRAINT "FK_document_source_groups_source" FOREIGN KEY ("sourceId")
          REFERENCES "document_sources"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_document_source_groups_group" FOREIGN KEY ("groupId")
          REFERENCES "document_groups"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_document_source_groups_group"
      ON "document_source_groups" ("groupId")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "document_source_groups"`);
    await queryRunner.query(`DROP TABLE "document_sources"`);
    await queryRunner.query(`DROP TABLE "document_spaces"`);
    await queryRunner.query(`DROP TABLE "document_group_members"`);
    await queryRunner.query(`DROP TABLE "document_groups"`);
  }
}
