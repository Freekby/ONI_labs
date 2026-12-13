import { ApiProperty } from '@nestjs/swagger';
import { Expose, plainToInstance } from 'class-transformer';
import { IsEnum, IsString } from 'class-validator';
import {
  TransactionStatus,
  TransactionType,
} from '../transaction.types';
import { TransactionEntity } from '../entities/transaction.entity';

/**
 * DTO ответа с транзакцией (глава 4).
 */
export class TransactionDto {
  @ApiProperty({
    description: 'Идентификатор транзакции',
    type: String,
  })
  @IsString()
  @Expose()
  id: string;

  @ApiProperty({
    description: 'Идентификатор пользователя',
    type: String,
  })
  @IsString()
  @Expose()
  userId: string;

  @ApiProperty({
    description: 'Сумма в копейках',
    type: String,
  })
  @IsString()
  @Expose()
  amount: string;

  @ApiProperty({
    description: 'Тип транзакции',
    required: false,
    enum: TransactionType,
  })
  @Expose()
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({
    description: 'Статус транзакции',
    required: false,
    enum: TransactionStatus,
  })
  @Expose()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @ApiProperty({
    description: 'Дата создания',
    type: Date,
  })
  @Expose()
  createdAt: Date;

  @ApiProperty({
    description: 'Дата последнего изменения',
    type: Date,
  })
  @Expose()
  updatedAt: Date;

  constructor(entity: Partial<TransactionEntity>) {
    return plainToInstance(TransactionDto, entity, {
      excludeExtraneousValues: true,
    });
  }
}
