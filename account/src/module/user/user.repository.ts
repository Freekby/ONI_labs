import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeepPartial, Repository, SelectQueryBuilder } from 'typeorm';
import { UserEntity } from './entities/user.entity';
import { ChangeBalanceParams, CheckExistUserParams, FindUserParams } from './user.types';

/**
 * Репозиторий пользователей — паттерн «Репозиторий» (глава 1):
 * абстрагирует работу с PostgreSQL от бизнес-логики.
 */
@Injectable()
export class UserRepository {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
  ) {}

  async createUser<T extends DeepPartial<UserEntity>>(entity: T): Promise<UserEntity> {
    return this.userRepository.save(entity);
  }

  async findById(userId: string): Promise<UserEntity | undefined> {
    return this.userRepository.findOneBy({ userId });
  }

  async findByLogin(login: string): Promise<UserEntity | undefined> {
    return this.userRepository.findOneBy({ login, isDeleted: false });
  }

  async findAndCount(params: FindUserParams): Promise<{ items: UserEntity[]; total: number }> {
    const [items, total] = await this.qb(params).getManyAndCount();
    return { items, total };
  }

  async updateUser(params: DeepPartial<UserEntity>): Promise<void> {
    // balance и isDeleted меняются только отдельными методами
    // changeBalance / deleteUser — в обновлении профиля их быть не должно
    const { balance: _balance, isDeleted: _isDeleted, ...updateUser } = params;
    await this.userRepository.update({ userId: params.userId }, updateUser);
  }

  async changeBalance(params: ChangeBalanceParams): Promise<void> {
    const { userId, balance } = params;
    await this.userRepository.update({ userId }, { balance });
  }

  /** Мягкое удаление: пользователь остается в базе с флагом isDeleted (глава 4) */
  async deleteUser(userId: string): Promise<void> {
    await this.userRepository.update({ userId }, { isDeleted: true });
  }

  async checkExistUser(params: CheckExistUserParams, alias = 'user'): Promise<boolean> {
    const query = this.userRepository.createQueryBuilder(alias);

    query.where(`${alias}.login = :login`, { login: params.login });
    query.orWhere(`${alias}.phone = :phone`, { phone: params.phone });
    query.andWhere(`${alias}.isDeleted = :isDeleted`, { isDeleted: false });

    const result = await query.getOne();
    return result ? true : false;
  }

  /**
   * QueryBuilder с необязательными фильтрами и пагинацией.
   * Удаленные пользователи не возвращаются никогда.
   */
  qb(params: FindUserParams = {}, alias = 'user'): SelectQueryBuilder<UserEntity> {
    const query = this.userRepository.createQueryBuilder(alias);

    query.andWhere(`${alias}.isDeleted = :isDeleted`, { isDeleted: false });

    if (params?.userIds?.length) {
      query.andWhere(`${alias}.userId in (:...userIds)`, {
        userIds: params.userIds,
      });
    }

    if (params?.phones?.length) {
      query.andWhere(`${alias}.phone in (:...phones)`, {
        phones: params.phones,
      });
    }

    if (params?.login) {
      query.andWhere(`${alias}.login = :login`, { login: params.login });
    }

    // Пагинация
    if (params.take) {
      query.take(params.take);
    }
    if (params.skip) {
      query.skip(params.skip);
    }

    return query;
  }
}
