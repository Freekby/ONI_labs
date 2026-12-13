import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Создание таблицы пользователей (глава 1).
 */
export class AddUserEntity1690054532215 implements MigrationInterface {
  name = 'AddUserEntity1690054532215';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "user" (
        "user_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "login" character varying(20) NOT NULL,
        "phone" character varying(20) NOT NULL,
        "firstName" character varying NOT NULL,
        "lastName" character varying NOT NULL,
        "middleName" character varying,
        "email" character varying,
        "passwordHash" character varying NOT NULL,
        "passwordSalt" character varying NOT NULL,
        CONSTRAINT "PK_user_user_id" PRIMARY KEY ("user_id")
      )`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."user_id" IS 'Идентификатор пользователя'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."login" IS 'Логин пользователя'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."phone" IS 'Номер телефона пользователя'`,
    );
    await queryRunner.query(`COMMENT ON COLUMN "user"."firstName" IS 'Имя'`);
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."lastName" IS 'Фамилия'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."middleName" IS 'Отчество'`,
    );
    await queryRunner.query(`COMMENT ON COLUMN "user"."email" IS 'E-mail'`);
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."passwordHash" IS 'Хеш пароля'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "user"."passwordSalt" IS 'Соль пароля'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user"`);
  }
}
