import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Создание таблицы транзакций (глава 4).
 */
export class InitTransaction1692132208313 implements MigrationInterface {
  name = 'InitTransaction1692132208313';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "transaction_type_enum" AS ENUM('WITHDRAWL', 'DEPOSIT', 'TRANSFER')`,
    );
    await queryRunner.query(
      `CREATE TYPE "transaction_status_enum" AS ENUM('IN_PROGRESS', 'COMPLETED', 'FAILED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "transaction" (
        "transaction_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "amount" character varying NOT NULL,
        "type" "transaction_type_enum" NOT NULL,
        "status" "transaction_status_enum" NOT NULL DEFAULT 'IN_PROGRESS',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_transaction_transaction_id" PRIMARY KEY ("transaction_id")
      )`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "transaction"."transaction_id" IS 'Идентификатор транзакции'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "transaction"."user_id" IS 'Идентификатор пользователя, совершающего транзакцию'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "transaction"."amount" IS 'Сумма транзакции в копейках'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "transaction"."type" IS 'Тип транзакции'`,
    );
    await queryRunner.query(
      `COMMENT ON COLUMN "transaction"."status" IS 'Статус транзакции'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "transaction"`);
    await queryRunner.query(`DROP TYPE "transaction_status_enum"`);
    await queryRunner.query(`DROP TYPE "transaction_type_enum"`);
  }
}
