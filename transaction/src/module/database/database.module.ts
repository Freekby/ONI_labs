import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TypeOrmModuleOptions } from '@nestjs/typeorm/dist/interfaces/typeorm-options.interface';
import { TransactionEntity } from '../transaction/entities/transaction.entity';
import migrations from './migrations';

/**
 * Модуль подключения к PostgreSQL (transaction-db).
 * Миграции запускаются автоматически при старте (DB_MIGRATIONS_RUN=true).
 */
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): TypeOrmModuleOptions => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST'),
        port: Number(config.get('DB_PORT')),
        username: config.get<string>('DB_USERNAME'),
        password: config.get<string>('DB_PASSWORD'),
        database: config.get<string>('DB_DATABASE'),
        logging: config.get('DB_LOGGING') === 'true',
        synchronize: false,
        entities: [TransactionEntity],
        migrations,
        migrationsRun: config.get('DB_MIGRATIONS_RUN') === 'true',
        migrationsTableName:
          config.get<string>('DB_MIGRATIONS_TABLE_NAME') ||
          'database_migrations',
      }),
    }),
  ],
})
export class DatabaseModule {}
