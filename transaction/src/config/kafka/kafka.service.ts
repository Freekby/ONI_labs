import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { ClientKafka } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
import { KAFKA_CLIENT } from './kafka.constant';
import { KafkaEvent } from './kafka.interface';

/**
 * Обёртка над Kafka-клиентом: публикация событий в брокер.
 * Подключение устанавливается при старте модуля (OnModuleInit).
 */
@Injectable()
export class KafkaService implements OnModuleInit {
  constructor(
    @Inject(KAFKA_CLIENT) private readonly kafkaClient: ClientKafka,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.kafkaClient.connect();
  }

  /**
   * Публикация события (fire-and-forget) в топик Kafka.
   */
  async produce(event: KafkaEvent<unknown>): Promise<void> {
    const request = this.kafkaClient.emit(event.eventName, event.data);
    await lastValueFrom(request);
  }

  /**
   * Запрос-ответ через Kafka (RPC поверх брокера).
   */
  async send<Data, Result>(event: KafkaEvent<Data>): Promise<Result> {
    const request = this.kafkaClient.send(event.eventName, event.data);
    return (await lastValueFrom(request)) as Result;
  }
}
