import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Добавление баланса и флага мягкого удаления (глава 4).
 */
export class AddBalanceAndIsDeleted1692024674682
  implements MigrationInterface
{
  name = 'AddBalanceAndIsDeleted1692024674682';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD "balance" character varying NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."balance" IS 'Баланс в копейках'`,
    );
    await queryRunner.query(
      `ALTER TABLE "user" ADD "isDeleted" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."isDeleted" IS 'Был ли удален аккаунт'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "isDeleted"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "balance"`);
  }
}
