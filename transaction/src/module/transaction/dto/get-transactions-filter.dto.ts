import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { TransactionStatus, TransactionType } from '../transaction.types';

/**
 * Фильтры для получения списка транзакций (глава 4).
 */
export class GetTransactionsFilterDto {
  @ApiProperty({
    description: 'Идентификаторы транзакций',
    type: [String],
    required: false,
  })
  @IsOptional()
  @IsString({ each: true })
  @Type(() => String)
  ids?: string[];

  @ApiProperty({
    description: 'Идентификаторы пользователей',
    type: [String],
    required: false,
  })
  @IsOptional()
  @IsString({ each: true })
  userIds?: string[];

  @ApiProperty({
    description: 'Сумма',
    type: [String],
    required: false,
  })
  @IsOptional()
  @IsString({ each: true })
  amounts?: string[];

  @ApiProperty({
    description: 'Тип транзакции',
    required: false,
    enum: TransactionType,
  })
  @IsOptional()
  @IsEnum(TransactionType)
  transactionType?: TransactionType;

  @ApiProperty({
    description: 'Статус транзакции',
    required: false,
    enum: TransactionStatus,
  })
  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @ApiProperty({
    description: 'Количество записей на странице',
    type: Number,
    required: false,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  readonly take?: number;

  @ApiProperty({
    description: 'Количество записей, которые нужно пропустить',
    type: Number,
    required: false,
    example: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  readonly skip?: number;
}
