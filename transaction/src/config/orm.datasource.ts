import 'dotenv/config';
import { DataSource } from 'typeorm';
import migrations from '../module/database/migrations';
import { TransactionEntity } from '../module/transaction/entities/transaction.entity';

/**
 * DataSource для CLI-команд миграций (npm run migration:*).
 */
export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: +process.env.DB_PORT,
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  synchronize: false,
  entities: [TransactionEntity],
  migrations,
  migrationsRun: process.env.DB_MIGRATIONS_RUN === 'true',
  migrationsTableName:
    process.env.DB_MIGRATIONS_TABLE_NAME || 'database_migrations',
});
