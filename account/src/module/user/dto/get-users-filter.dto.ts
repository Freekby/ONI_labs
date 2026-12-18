import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString } from 'class-validator';

/**
 * Фильтры для получения списка пользователей (глава 1).
 */
export class GetUserFilterDto {
  @ApiProperty({
    description: 'Идентификаторы пользователей',
    type: [String],
    required: false,
    example: ['518f7913-36b8-4c0a-c0f1-c742e251acdf'],
  })
  @IsOptional()
  @IsString({ each: true })
  readonly userIds?: string[];

  @ApiProperty({
    description: 'Номера телефонов',
    type: [String],
    required: false,
    example: ['79001110102', '79001110103'],
  })
  @IsOptional()
  @IsString({ each: true })
  readonly phones?: string[];

  @ApiProperty({
    description: 'Логин пользователя',
    type: String,
    required: false,
    example: 'ivanov',
  })
  @IsOptional()
  @IsString()
  readonly login?: string;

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
