import { BadRequestException, Injectable } from '@nestjs/common';
import { TransactionRepository } from './transaction.repository';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { GetTransactionsFilterDto } from './dto/get-transactions-filter.dto';
import { TransactionDto } from './dto/transaction.dto';
import { KafkaService } from 'src/config/kafka/kafka.service';
import {
  BalanceChanedStatus,
  EventBalanceChangedData,
  EventNameEnum,
  EventTransactionSavedData,
  TransactionStatus,
  TransactionType,
} from './transaction.types';

/**
 * Бизнес-логика транзакций (глава 4).
 *
 * Паттерн Saga:
 *   1) создаем запись о транзакции со статусом IN_PROGRESS;
 *   2) публикуем событие TransactionSaved в Kafka;
 *   3) сервис Account изменяет баланс и публикует BalanceChanged;
 *   4) по событию BalanceChanged меняем статус на COMPLETED/FAILED.
 */
@Injectable()
export class TransactionService {
  constructor(
    private readonly transactionRepository: TransactionRepository,
    private readonly kafkaService: KafkaService,
  ) {}

  async create(params: CreateTransactionDto): Promise<void> {
    const { userId, amount, transactionType, recipient } = params;

    if (transactionType === TransactionType.TRANSFER) {
      if (!recipient) {
        throw new BadRequestException(
          'Field "recipient" is required for TRANSFER',
        );
      }
      return this.createTransferTransaction(params);
    }

    const transaction = await this.transactionRepository.createTransaction({
      userId,
      amount,
      type: transactionType,
    });

    const data: EventTransactionSavedData = {
      userId,
      amount,
      transactionId: transaction.id,
      transactionType,
    };

    await this.kafkaService.produce({
      eventName: EventNameEnum.TransactionSaved,
      data,
    });
  }

  /** Перевод средств: две записи (списание + пополнение) и два события */
  async createTransferTransaction(params: CreateTransactionDto): Promise<void> {
    const { userId, amount, recipient } = params;

    const transactionWithdrawl =
      await this.transactionRepository.createTransaction({
        userId,
        amount: '-' + amount,
        type: TransactionType.TRANSFER,
      });

    const dataWithdrawl: EventTransactionSavedData = {
      userId,
      amount,
      transactionId: transactionWithdrawl.id,
      transactionType: TransactionType.WITHDRAWL,
    };

    await this.kafkaService.produce({
      eventName: EventNameEnum.TransactionSaved,
      data: dataWithdrawl,
    });

    const transactionDeposit =
      await this.transactionRepository.createTransaction({
        userId: recipient,
        amount,
        type: TransactionType.TRANSFER,
      });

    const dataDeposit: EventTransactionSavedData = {
      userId: recipient,
      amount,
      transactionId: transactionDeposit.id,
      transactionType: TransactionType.DEPOSIT,
    };

    await this.kafkaService.produce({
      eventName: EventNameEnum.TransactionSaved,
      data: dataDeposit,
    });
  }

  /** Обновление статуса по событию BalanceChanged из Account */
  async updateStatus(params: EventBalanceChangedData): Promise<void> {
    const { transactionId, status } = params;

    let transactionStatus = TransactionStatus.COMPLETED;
    if (status === BalanceChanedStatus.FAILED) {
      transactionStatus = TransactionStatus.FAILED;
    }

    await this.transactionRepository.updateStatus(
      transactionId,
      transactionStatus,
    );
  }

  async getTransaction(id: string): Promise<TransactionDto> {
    const transaction = await this.transactionRepository.findById(id);
    return new TransactionDto(transaction);
  }

  async getTransactions(
    params: GetTransactionsFilterDto,
  ): Promise<{ items: TransactionDto[]; total: number }> {
    const { items, total } = await this.transactionRepository.findByParams({
      ...params,
      type: params.transactionType,
    });
    return {
      items: items.map((transaction) => new TransactionDto(transaction)),
      total,
    };
  }
}
