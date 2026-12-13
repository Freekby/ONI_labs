import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Индекс по полю login: аутентификация ищет пользователя по логину (глава 4).
 */
export class AddIndexForFieldLogin1691005113501 implements MigrationInterface {
  name = 'AddIndexForFieldLogin1691005113501';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_user_login" ON "user" ("login")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_user_login"`);
  }
}
