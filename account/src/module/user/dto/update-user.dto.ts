import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';

/**
 * DTO обновления пользователя: все поля CreateUserDto,
 * кроме пароля (пароль меняется отдельной логикой и
 * в базе хранится только в виде hash/salt).
 */
export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['password'] as const),
) {}
