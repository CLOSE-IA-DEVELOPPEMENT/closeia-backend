import { MigrationInterface, QueryRunner } from 'typeorm';

/** L'étudiant peut retirer de sa liste un signalement traité. L'administration garde le sien. */
export class HideOwnReport1798800000000 implements MigrationInterface {
  name = 'HideOwnReport1798800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "conversation_messages" ADD COLUMN "reportHiddenAt" TIMESTAMP WITH TIME ZONE',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "conversation_messages" DROP COLUMN "reportHiddenAt"');
  }
}
