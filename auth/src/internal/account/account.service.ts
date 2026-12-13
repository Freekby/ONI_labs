import { Injectable, UnauthorizedException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import {
  GetUsersByFiltersParam,
  GetUsersResponse,
  VerificationParams,
} from './account.types';

/**
 * Внутренний клиент сервиса Account (глава 2):
 * проверка пароля и получение данных пользователя по HTTP.
 */
@Injectable()
export class InternalAccountService {
  constructor(
    private readonly config: ConfigService,
    private readonly httpService: HttpService,
  ) {}

  /**
   * Проверка корректности введенного пароля.
   * Если пользователя нет — Account возвращает 404,
   * что для Auth означает неуспешную аутентификацию.
   */
  async verification(params: VerificationParams): Promise<boolean> {
    const url = `${this.config.get('ACCOUNT_URL')}/user/verification`;
    try {
      const res = await this.httpService.axiosRef.get<boolean>(url, {
        params,
      });
      return res.data;
    } catch (error: unknown) {
      throw new UnauthorizedException();
    }
  }

  /** Получение пользователей по фильтрам (login, userIds, phones) */
  async getUsersByFilter(
    params: GetUsersByFiltersParam,
  ): Promise<GetUsersResponse> {
    const url = `${this.config.get('ACCOUNT_URL')}/user`;
    const res = await this.httpService.axiosRef.get<GetUsersResponse>(url, {
      params,
    });

    return res.data;
  }
}
