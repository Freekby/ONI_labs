import * as crypto from 'node:crypto';
import * as argon from 'argon2';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { REDIS_TOKEN } from 'src/config/redis/redis.constant';
import { KafkaService } from 'src/config/kafka/kafka.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { GetUserFilterDto } from './dto/get-users-filter.dto';
import { ChangeBalanceDto } from './dto/change-balance.dto';
import { SignInDto } from './dto/sign-in.dto';
import { UserDto } from './dto/user.dto';
import { UserRepository } from './user.repository';
import {
  BalanceChanedStatus,
  EventBalanceChangedData,
  EventNameEnum,
  EventTransactionSavedData,
  TransactionType,
} from './user.types';

/**
 * Бизнес-логика пользователей (главы 1–4).
 */
@Injectable()
export class UserService {
  constructor(
    @Inject(REDIS_TOKEN) private readonly redis: Redis,
    private readonly userRepository: UserRepository,
    private readonly kafkaService: KafkaService,
  ) {}

  async create(user: CreateUserDto): Promise<void> {
    const userExist = await this.userRepository.checkExistUser({
      phone: user.phone,
      login: user.login,
    });
    if (userExist) {
      throw new ConflictException('User already exist');
    }

    const salt = crypto.randomBytes(32);
    const hash = await argon.hash(user.password, { salt });

    await this.userRepository.createUser({
      passwordHash: hash,
      passwordSalt: salt.toString('hex'),
      ...user,
    });
  }

  async findAll(
    getUserFilterDto: GetUserFilterDto,
  ): Promise<{ items: UserDto[]; total: number }> {
    const { items: users, total } = await this.userRepository.findAndCount(
      getUserFilterDto,
    );
    const dtos = users.map((user) => new UserDto(user));
    return { items: dtos, total };
  }

  async findOne(id: string): Promise<UserDto> {
    const user = await this.userRepository.findById(id);
    if (!user || user.isDeleted) {
      throw new NotFoundException('User not found');
    }
    return new UserDto(user);
  }

  update(id: string, updateUserDto: UpdateUserDto) {
    return this.userRepository.updateUser({ userId: id, ...updateUserDto });
  }

  async remove(id: string): Promise<void> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    // Сначала удаляем запись из Redis, потом из PostgreSQL:
    // мертвая запись в Redis хуже, чем ее временное отсутствие (глава 3)
    await this.redis.del(user.login);

    return this.userRepository.deleteUser(id);
  }

  /** Проверка корректности введенного пароля (глава 2) */
  async verification({ login, password }: SignInDto): Promise<boolean> {
    const user = await this.userRepository.findByLogin(login);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    return argon.verify(user.passwordHash, password);
  }

  /** Прямое изменение баланса (HTTP, глава 4) */
  async changeBalance(params: ChangeBalanceDto): Promise<void> {
    const { userId, amount, transactionType } = params;
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const newBalance = this.calculateBalance(
      user.balance,
      amount,
      transactionType,
    );

    await this.userRepository.changeBalance({
      userId,
      balance: newBalance.toString(),
    });
  }

  /**
   * Участие в паттерне Saga (глава 4): получение события
   * TransactionSaved из Kafka, изменение баланса и публикация
   * события BalanceChanged со статусом COMPLETED/FAILED.
   */
  async applyTransactionSaved(
    message: EventTransactionSavedData,
  ): Promise<void> {
    const { userId, amount, transactionType, transactionId } = message;

    try {
      const user = await this.userRepository.findById(userId);
      if (!user) {
        throw new NotFoundException('User not found');
      }

      const newBalance = this.calculateBalance(
        user.balance,
        amount,
        transactionType,
      );

      await this.userRepository.changeBalance({
        userId,
        balance: newBalance.toString(),
      });

      const data: EventBalanceChangedData = {
        transactionId,
        status: BalanceChanedStatus.COMPLETED,
      };
      await this.kafkaService.produce({
        eventName: EventNameEnum.BalanceChanged,
        data,
      });
    } catch (error: unknown) {
      const data: EventBalanceChangedData = {
        transactionId,
        status: BalanceChanedStatus.FAILED,
      };
      await this.kafkaService.produce({
        eventName: EventNameEnum.BalanceChanged,
        data,
      });
    }
  }

  private calculateBalance(
    balance: string,
    amount: string,
    transactionType: TransactionType,
  ): number {
    let newBalance: number;

    if (transactionType === TransactionType.DEPOSIT) {
      newBalance = Number(balance) + Number(amount);
    } else if (transactionType === TransactionType.WITHDRAWL) {
      newBalance = Number(balance) - Number(amount);
    } else {
      throw new ConflictException('Unknown transaction type');
    }

    if (newBalance < 0) {
      throw new ConflictException('Insufficient funds');
    }

    return newBalance;
  }
}
