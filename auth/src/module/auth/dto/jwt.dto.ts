import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

/**
 * DTO пары токенов и перевыпуска (глава 2).
 */
export class JwtDto {
  @ApiProperty({
    type: String,
    description: 'access JWT',
    required: true,
  })
  access: string;

  @ApiProperty({
    type: String,
    description: 'refresh JWT',
    required: true,
  })
  refresh: string;
}

export class RefreshJwtDto {
  @ApiProperty({
    type: String,
    description: 'refresh JWT',
    required: true,
  })
  @IsNotEmpty({ message: 'Поле "refresh" должно быть заполнено' })
  @IsString({ message: 'Поле "refresh" должно быть строкой' })
  readonly refresh: string;
}
