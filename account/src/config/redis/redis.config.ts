import 'dotenv/config';
import { RedisModuleOptions } from './redis.interface';

/**
 * Фабрика опций подключения к Redis (глава 3).
 * Данные берутся из переменных окружения.
 */
export const redisOptionsModuleFactory = (): RedisModuleOptions => {
  const options: RedisModuleOptions = {
    config: {
      host: process.env.REDIS_HOST,
      port: +process.env.REDIS_PORT,
      password: process.env.REDIS_PASSWORD,
      retryStrategy: (times: number) => Math.min(times * 200, 5000),
      maxRetriesPerRequest: 3,
    },
  };

  return options;
};
