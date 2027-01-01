import { MigrationInterface, QueryRunner } from 'typeorm';

/** Assistance AR : objets réels reconnus par QR code, avec leurs étapes et documents. */
export class CreateEquipments1798700000000 implements MigrationInterface {
  name = 'CreateEquipments1798700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "equipments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "spaceId" uuid NOT NULL,
        "name" character varying(160) NOT NULL,
        "description" text,
        "location" character varying(160),
        "sourceKeys" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "steps" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "createdBy" uuid,
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_equipments" PRIMARY KEY ("id"),
        CONSTRAINT "FK_equipments_space" FOREIGN KEY ("spaceId")
          REFERENCES "document_spaces"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_equipments_creator" FOREIGN KEY ("createdBy")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_equipments_space" ON "equipments" ("spaceId")`);
    await queryRunner.query('ALTER TABLE "equipments" ENABLE ROW LEVEL SECURITY');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "equipments"`);
  }
}
