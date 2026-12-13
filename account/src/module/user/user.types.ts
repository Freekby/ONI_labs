/**
 * Типы и перечисления модуля User (главы 1, 3, 4).
 */

export type FindUserParams = {
  userIds?: string[];
  phones?: string[];
  login?: string;
  take?: number;
  skip?: number;
};

export type CheckExistUserParams = {
  phone: string;
  login: string;
};

/** Типы операций с балансом (на стороне Account нет TRANSFER) */
export enum TransactionType {
  WITHDRAWL = 'WITHDRAWL',
  DEPOSIT = 'DEPOSIT',
}

/** Статус результата изменения баланса в Account */
export enum BalanceChanedStatus {
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

/** Названия событий Kafka (топиков) */
export enum EventNameEnum {
  TransactionSaved = 'TransactionSaved',
  BalanceChanged = 'BalanceChanged',
}

/** Данные события: транзакция сохранена в Transaction */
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

export type ChangeBalanceParams = {
  userId: string;
  balance: string;
};
