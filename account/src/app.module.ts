import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/application.config';
import { DatabaseModule } from './module/database/database.module';
import { UserModule } from './module/user/user.module';
import { RedisModule } from './config/redis/redis.module';
import { KafkaModule } from './config/kafka/kafka.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    DatabaseModule,
    RedisModule,
    KafkaModule,
    UserModule,
  ],
})
export class AppModule {}
