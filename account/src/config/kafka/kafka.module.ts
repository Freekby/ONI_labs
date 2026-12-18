import { Module } from '@nestjs/common';
import { ClientProvider, ClientsModule } from '@nestjs/microservices';
import { KAFKA_CLIENT } from './kafka.constant';
import { kafkaOptionsFactory } from './kafka.config';
import { KafkaService } from './kafka.service';

/**
 * Модуль подключения к Kafka (глава 4).
 * Регистрирует клиент с токеном KAFKA_CLIENT и
 * предоставляет KafkaService для публикации событий.
 */
@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: KAFKA_CLIENT as unknown as string,
        useFactory: async (): Promise<ClientProvider> => kafkaOptionsFactory(),
      },
    ]),
  ],
  providers: [KafkaService],
  exports: [KafkaService],
})
export class KafkaModule {}
