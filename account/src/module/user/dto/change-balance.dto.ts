import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { IsEnum, IsString } from 'class-validator';
import { TransactionType } from '../user.types';

/**
 * DTO изменения баланса (глава 4).
 */
export class ChangeBalanceDto {
  @ApiProperty({
    description: 'Идентификатор пользователя',
    required: true,
    type: String,
  })
  @Expose()
  @IsString()
  userId: string;

  @ApiProperty({
    description: 'Сумма в копейках',
    required: true,
    type: String,
    example: '1000',
  })
  @Expose()
  @IsString()
  amount: string;

  @ApiProperty({
    description: 'Тип транзакции',
    required: true,
    enum: TransactionType,
  })
  @Expose()
  @IsEnum(TransactionType)
  transactionType: TransactionType;
}
