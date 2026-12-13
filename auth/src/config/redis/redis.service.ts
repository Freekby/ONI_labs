import { Redis } from 'ioredis';
import { RedisModuleOptions } from './redis.interface';

export function createRedisConnection(options: RedisModuleOptions): Redis {
  const { config } = options;

  const client = config?.url
    ? new Redis(config.url, config)
    : new Redis(config);

  // Обработчик ошибок подключения: сервис продолжает работать
  // и повторяет попытки подключения (retryStrategy), не падая сам.
  client.on('error', (error: Error) => {
    // eslint-disable-next-line no-console
    console.warn(`[Redis] connection error: ${error.message}`);
  });

  return client;
}
