import { Controller } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { TransactionService } from './transaction.service';
import {
  EventBalanceChangedData,
  EventNameEnum,
} from './transaction.types';

/**
 * Kafka-контроллер: подписание на событие BalanceChanged
 * (паттерн Saga, глава 4).
 */
@Controller()
export class TransactionKafkaController {
  constructor(private readonly transactionService: TransactionService) {}

  @EventPattern(EventNameEnum.BalanceChanged)
  async handleBalanceChanged(
    @Payload() message: EventBalanceChangedData,
  ): Promise<void> {
    await this.transactionService.updateStatus(message);
  }
}
