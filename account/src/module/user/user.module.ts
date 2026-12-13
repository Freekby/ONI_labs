import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from './entities/user.entity';
import { UserController } from './user.controller';
import { UserKafkaController } from './user.kafka-controller';
import { UserRepository } from './user.repository';
import { UserService } from './user.service';
import { RedisModule } from 'src/config/redis/redis.module';
import { KafkaModule } from 'src/config/kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity]),
    RedisModule,
    KafkaModule,
  ],
  providers: [UserService, UserRepository],
  controllers: [UserController, UserKafkaController],
})
export class UserModule {}
