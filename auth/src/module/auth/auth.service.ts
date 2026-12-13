import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { InternalAccountService } from 'src/internal/account/account.service';
import { REDIS_TOKEN } from 'src/config/redis/redis.constant';
import { SignInDto } from './dto/sign-in.dto';
import { JwtDto, RefreshJwtDto } from './dto/jwt.dto';

/**
 * Аутентификация и авторизация (главы 2, 3).
 *
 * login:
 *   1) проверка пароля в сервисе Account;
 *   2) получение userId из Redis (кеш login -> userId),
 *      при отсутствии — запрос в Account;
 *   3) выпуск пары access/refresh JWT.
 *
 * refreshToken:
 *   1) проверка refresh-токена;
 *   2) проверка существования пользователя в Account;
 *   3) перевыпуск пары токенов.
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(REDIS_TOKEN) private readonly redis: Redis,
    private readonly accountServiceInternal: InternalAccountService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(params: SignInDto): Promise<JwtDto> {
    const isPasswordCorrect = await this.accountServiceInternal.verification(
      params,
    );
    if (!isPasswordCorrect) {
      throw new UnauthorizedException();
    }

    // Получение userId из Redis (кеш login -> userId), глава 3
    let userId = await this.redis.get(params.login);

    if (!userId) {
      const users = await this.accountServiceInternal.getUsersByFilter({
        login: params.login,
      });

      if (!users.items.length) {
        throw new NotFoundException('User not found');
      }

      userId = users.items[0].userId;

      // Добавление login:userId в Redis
      await this.redis.set(params.login, userId);
    }

    return this.signPair({ login: params.login, userId });
  }

  async refreshToken(params: RefreshJwtDto): Promise<JwtDto> {
    let jwtPayload: { userId: string; login: string };

    try {
      jwtPayload = this.jwtService.verify(params.refresh, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
        algorithms: [this.config.get('JWT_ALG')],
      });
    } catch (error: unknown) {
      throw new UnauthorizedException();
    }

    const { items: users } = await this.accountServiceInternal.getUsersByFilter({
      userIds: [jwtPayload.userId],
    });

    if (!users.length) {
      throw new NotFoundException('User not found');
    }

    return this.signPair({ login: users[0].login, userId: users[0].userId });
  }

  /** Формирование пары access/refresh токенов */
  private signPair(payload: { login: string; userId: string }): JwtDto {
    const access = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      algorithm: this.config.get('JWT_ALG'),
      expiresIn: this.config.get('JWT_ACCESS_EXP'),
    });
    const refresh = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      algorithm: this.config.get('JWT_ALG'),
      expiresIn: this.config.get('JWT_REFRESH_EXP'),
    });

    return { access, refresh };
  }
}
