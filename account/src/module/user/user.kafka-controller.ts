import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { UserService } from './user.service';
import {
  EventNameEnum,
  EventTransactionSavedData,
} from './user.types';

/**
 * Kafka-контроллер: подписание на событие TransactionSaved
 * (паттерн Saga, глава 4).
 */
@Controller()
export class UserKafkaController {
  constructor(private readonly userService: UserService) {}

  @EventPattern(EventNameEnum.TransactionSaved)
  async handleTransactionSaved(
    @Payload() message: EventTransactionSavedData,
  ): Promise<void> {
    await this.userService.applyTransactionSaved(message);
  }
}
