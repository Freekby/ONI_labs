import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Составной индекс по полям login и phone (глава 4).
 */
export class AddIndexForLoginAndPhone1691008721966
  implements MigrationInterface
{
  name = 'AddIndexForLoginAndPhone1691008721966';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_user_login_phone" ON "user" ("login", "phone")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_user_login_phone"`);
  }
}
