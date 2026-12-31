import { MigrationInterface, QueryRunner } from 'typeorm';

// Notifications : catégorie + jetons push ; Réalité augmentée : lieux de l'établissement.
export class AddPushTokensArPlacesNotificationCategory1798600000000 implements MigrationInterface {
  name = 'AddPushTokensArPlacesNotificationCategory1798600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "category" character varying(20) NOT NULL DEFAULT 'general'`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "push_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "token" character varying(200) NOT NULL,
        "platform" character varying(10) NOT NULL DEFAULT 'android',
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_push_tokens" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_push_tokens_token" UNIQUE ("token"),
        CONSTRAINT "FK_push_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_push_tokens_user" ON "push_tokens" ("userId")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ar_places" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "schoolId" uuid NOT NULL,
        "code" character varying(40) NOT NULL,
        "name" character varying(120) NOT NULL,
        "description" text NOT NULL DEFAULT '',
        "x" double precision NOT NULL,
        "y" double precision NOT NULL,
        "floor" integer NOT NULL DEFAULT 0,
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ar_places" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_ar_places_school_code" UNIQUE ("schoolId", "code"),
        CONSTRAINT "FK_ar_places_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "ar_places"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_push_tokens_user"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "push_tokens"`);
    await queryRunner.query(`ALTER TABLE "notifications" DROP COLUMN IF EXISTS "category"`);
  }
}
