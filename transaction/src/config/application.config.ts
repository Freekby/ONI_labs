import { plainToInstance } from 'class-transformer';
import { IsEnum, IsNumber, IsString, validateSync } from 'class-validator';

/**
 * Перечисление окружений, в которых может работать сервис.
 */
export enum Environment {
  LOCAL = 'local',
  DEV = 'dev',
  PROD = 'prod',
}

/**
 * Схема переменных окружения сервиса Transaction (глава 4).
 */
export class ApplicationConfig {
  @IsEnum(Environment)
  NODE_ENV: Environment;

  @IsString()
  SERVICE_NAME: string;

  @IsNumber()
  HTTP_PORT: number;

  @IsString()
  HTTP_PREFIX: string;

  // --- DATABASE ---
  @IsString()
  DB_HOST: string;

  @IsNumber()
  DB_PORT: number;

  @IsString()
  DB_DATABASE: string;

  @IsString()
  DB_USERNAME: string;

  @IsString()
  DB_PASSWORD: string;

  // --- KAFKA ---
  @IsString()
  KAFKA_CLIENT_ID: string;

  @IsString()
  KAFKA_CONSUMER_GROUP_ID: string;

  @IsString()
  KAFKA_CLIENT_BROKERS: string;
}

export function validateEnvironment(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const validated = plainToInstance(ApplicationConfig, config, {
    enableImplicitConversion: true,
  });
  const errors = validateSync(validated, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    const messages = errors.map(
      (error) =>
        `${error.property}: ${Object.values(error.constraints || {}).join(', ')}`,
    );
    throw new Error(`Invalid environment configuration:\n  ${messages.join('\n  ')}`);
  }

  return config;
}
