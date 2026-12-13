import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { MicroserviceOptions } from '@nestjs/microservices';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { kafkaOptionsFactory } from './config/kafka/kafka.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Глобальный префикс: /api/transaction
  app.setGlobalPrefix(config.get('HTTP_PREFIX'));

  // Валидация входящих DTO (class-validator)
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: false,
    }),
  );

  // Подключение к Kafka (подписка на событие BalanceChanged)
  app.connectMicroservice<MicroserviceOptions>(kafkaOptionsFactory());

  // Swagger: /api/transaction/docs
  const swaggerConfig = new DocumentBuilder()
    .setTitle(`${config.get('SERVICE_NAME')} microservice`)
    .setDescription('API Documentation')
    .addServer(
      `http://${config.get('HTTP_HOST')}:${config.get('HTTP_PORT')}${config.get('HTTP_PREFIX')}`,
    )
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${config.get('HTTP_PREFIX')}/docs`, app, document);

  // Подписка на брокер сообщений
  await app.startAllMicroservices();
  await app.listen(config.get<number>('HTTP_PORT'), config.get<string>('HTTP_HOST') || '0.0.0.0');
}
bootstrap();
