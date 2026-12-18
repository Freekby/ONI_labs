import { Module } from '@nestjs/common';
import { redisOptionsModuleFactory } from './redis.config';
import { createRedisConnection } from './redis.service';
import { REDIS_MODULE_OPTIONS, REDIS_TOKEN } from './redis.constant';

const config = redisOptionsModuleFactory();

/**
 * Собственный модуль подключения Redis (глава 3).
 * Возвращает подключение по токену REDIS_TOKEN.
 */
@Module({
  providers: [
    {
      provide: REDIS_MODULE_OPTIONS,
      useValue: config,
    },
    {
      inject: [REDIS_MODULE_OPTIONS],
      provide: REDIS_TOKEN,
      useFactory: () => createRedisConnection(config),
    },
  ],
  exports: [REDIS_TOKEN],
})
export class RedisModule {}
