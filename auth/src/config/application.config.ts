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
 * Схема переменных окружения сервиса Auth (главы 2, 3).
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

  // --- JWT ---
  @IsString()
  JWT_ALG: string;

  @IsString()
  JWT_ACCESS_SECRET: string;

  @IsString()
  JWT_ACCESS_EXP: string;

  @IsString()
  JWT_REFRESH_SECRET: string;

  @IsString()
  JWT_REFRESH_EXP: string;

  // --- REDIS ---
  @IsString()
  REDIS_HOST: string;

  @IsNumber()
  REDIS_PORT: number;

  @IsString()
  REDIS_PASSWORD: string;

  // --- Интеграция с Account ---
  @IsString()
  ACCOUNT_URL: string;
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
