import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Taille des salles, facultative : l'ancienne version du serveur continue de fonctionner. */
export class AddArPlaceSize1799100000000 implements MigrationInterface {
  name = 'AddArPlaceSize1799100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ar_places"
      ADD COLUMN "width" double precision,
      ADD COLUMN "depth" double precision
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "ar_places" DROP COLUMN "depth", DROP COLUMN "width"`);
  }
}
