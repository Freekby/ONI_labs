import { ApiProperty } from '@nestjs/swagger';
import { Expose } from 'class-transformer';
import { IsOptional, IsString } from 'class-validator';

/**
 * DTO создания пользователя (глава 1).
 */
export class CreateUserDto {
  @ApiProperty({
    description: 'Логин пользователя',
    required: true,
    type: String,
    example: 'ivanov',
  })
  @Expose()
  @IsString()
  login: string;

  @ApiProperty({
    description: 'Пароль пользователя',
    required: true,
    type: String,
    example: 'S7tvZsVm1q',
  })
  @Expose()
  @IsString()
  password: string;

  @ApiProperty({
    description: 'Номер телефона пользователя',
    required: true,
    type: String,
    example: '79001110102',
  })
  @Expose()
  @IsString()
  phone: string;

  @ApiProperty({
    description: 'Имя пользователя',
    required: true,
    type: String,
    example: 'Иван',
  })
  @Expose()
  @IsString()
  firstName: string;

  @ApiProperty({
    description: 'Фамилия пользователя',
    required: true,
    type: String,
    example: 'Иванов',
  })
  @Expose()
  @IsString()
  lastName: string;

  @ApiProperty({
    description: 'Отчество пользователя',
    required: false,
    type: String,
    example: 'Иванович',
  })
  @Expose()
  @IsOptional()
  @IsString()
  middleName?: string;

  @ApiProperty({
    description: 'E-mail пользователя',
    required: false,
    type: String,
    example: 'ivanov@example.com',
  })
  @Expose()
  @IsOptional()
  @IsString()
  email?: string;
}
