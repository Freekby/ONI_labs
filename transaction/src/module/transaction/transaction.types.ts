/**
 * Типы и перечисления модуля Transaction (глава 4).
 */

/** Типы транзакций */
export enum TransactionType {
  WITHDRAWL = 'WITHDRAWL',
  DEPOSIT = 'DEPOSIT',
  TRANSFER = 'TRANSFER',
}

/** Статусы транзакции в жизненном цикле Saga */
export enum TransactionStatus {
  INPROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/** Результат изменения баланса в Account */
export enum BalanceChanedStatus {
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/** Названия событий Kafka (топиков) */
export enum EventNameEnum {
  TransactionSaved = 'TransactionSaved',
  BalanceChanged = 'BalanceChanged',
}

export type FindTransactionParams = {
  userIds?: string[];
  ids?: string[];
  type?: TransactionType;
  status?: TransactionStatus;
  amounts?: string[];
  take?: number;
  skip?: number;
};

/** Данные события: транзакция сохранена (публикуется в Kafka) */
export type EventTransactionSavedData = {
  userId: string;
  amount: string;
  transactionId: string;
  transactionType: TransactionType;
};

/** Данные события: баланс изменен в Account */
export type EventBalanceChangedData = {
  transactionId: string;
  status: BalanceChanedStatus;
};
