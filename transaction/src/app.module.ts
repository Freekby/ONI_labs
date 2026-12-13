import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/application.config';
import { DatabaseModule } from './module/database/database.module';
import { TransactionModule } from './module/transaction/transaction.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    DatabaseModule,
    TransactionModule,
  ],
})
export class AppModule {}
