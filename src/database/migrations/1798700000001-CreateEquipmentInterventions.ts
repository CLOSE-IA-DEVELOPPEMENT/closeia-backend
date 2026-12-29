import { MigrationInterface, QueryRunner } from 'typeorm';

/** Assistance AR : historique des passages sur un équipement. */
export class CreateEquipmentInterventions1798700000001 implements MigrationInterface {
  name = 'CreateEquipmentInterventions1798700000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "equipment_interventions" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "equipmentId" uuid NOT NULL,
        "equipmentName" character varying(160) NOT NULL,
        "userId" uuid,
        "confirmedSteps" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "photos" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "note" character varying(2000),
        "startedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "completedAt" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_equipment_interventions" PRIMARY KEY ("id"),
        CONSTRAINT "FK_interventions_equipment" FOREIGN KEY ("equipmentId")
          REFERENCES "equipments"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_interventions_user" FOREIGN KEY ("userId")
          REFERENCES "users"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_interventions_user" ON "equipment_interventions" ("userId", "startedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_interventions_equipment" ON "equipment_interventions" ("equipmentId", "startedAt")`,
    );
    await queryRunner.query('ALTER TABLE "equipment_interventions" ENABLE ROW LEVEL SECURITY');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "equipment_interventions"`);
  }
}
