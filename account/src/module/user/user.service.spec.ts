import * as argon from 'argon2';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_TOKEN } from '../../config/redis/redis.constant';
import { KafkaService } from '../../config/kafka/kafka.service';
import { UserService } from './user.service';
import { UserRepository } from './user.repository';
import { BalanceChanedStatus, EventNameEnum, TransactionType } from './user.types';
import { UserEntity } from './entities/user.entity';

jest.mock('argon2', () => ({
  hash: jest.fn(),
  verify: jest.fn(),
}));

const argonMock = argon as unknown as {
  hash: jest.Mock;
  verify: jest.Mock;
};

function buildUser(partial: Partial<UserEntity> = {}): UserEntity {
  return {
    userId: 'user-id',
    login: 'ivanov',
    phone: '79001110102',
    firstName: 'Иван',
    lastName: 'Иванов',
    middleName: '',
    email: 'ivanov@example.com',
    passwordHash: 'hash',
    passwordSalt: 'salt',
    balance: '0',
    isDeleted: false,
    ...partial,
  } as UserEntity;
}

describe('UserService', () => {
  let userService: UserService;
  let userRepository: jest.Mocked<UserRepository>;
  let kafkaService: jest.Mocked<KafkaService>;
  let redis: { del: jest.Mock };

  beforeEach(async () => {
    redis = { del: jest.fn().mockResolvedValue(1) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: REDIS_TOKEN,
          useValue: redis,
        },
        {
          provide: UserRepository,
          useValue: {
            createUser: jest.fn(),
            findById: jest.fn(),
            findByLogin: jest.fn(),
            findAndCount: jest.fn(),
            updateUser: jest.fn(),
            changeBalance: jest.fn(),
            deleteUser: jest.fn(),
            checkExistUser: jest.fn(),
          },
        },
        {
          provide: KafkaService,
          useValue: {
            produce: jest.fn(),
          },
        },
      ],
    }).compile();

    userService = module.get(UserService);
    userRepository = module.get(UserRepository);
    kafkaService = module.get(KafkaService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    argonMock.hash.mockReset();
    argonMock.verify.mockReset();
  });

  describe('create', () => {
    const dto = {
      login: 'ivanov',
      password: 'S7tvZsVm1q',
      phone: '79001110102',
      firstName: 'Иван',
      lastName: 'Иванов',
    };

    it('should throw ConflictException if user already exists', async () => {
      userRepository.checkExistUser.mockResolvedValue(true);

      await expect(userService.create(dto)).rejects.toThrow(ConflictException);
      expect(userRepository.createUser).not.toHaveBeenCalled();
    });

    it('should hash password with argon2 and store the user', async () => {
      userRepository.checkExistUser.mockResolvedValue(false);
      argonMock.hash.mockResolvedValue('hash');

      await userService.create(dto);

      expect(argonMock.hash).toHaveBeenCalledWith(dto.password, expect.objectContaining({ salt: expect.any(Buffer) }));
      expect(userRepository.createUser).toHaveBeenCalledWith(
        expect.objectContaining({
          login: dto.login,
          passwordHash: 'hash',
          passwordSalt: expect.any(String),
        }),
      );
      // соль имеет длину 32 байта, в hex — 64 символа
      expect(userRepository.createUser.mock.calls[0][0].passwordSalt).toHaveLength(64);
    });
  });

  describe('verification', () => {
    it('should throw NotFoundException when user is absent', async () => {
      userRepository.findByLogin.mockResolvedValue(undefined);

      await expect(userService.verification({ login: 'ivanov', password: 'pass' })).rejects.toThrow(NotFoundException);
    });

    it('should return true for a valid password', async () => {
      userRepository.findByLogin.mockResolvedValue(buildUser());
      argonMock.verify.mockResolvedValue(true);

      await expect(userService.verification({ login: 'ivanov', password: 'pass' })).resolves.toBe(true);
    });
  });

  describe('changeBalance', () => {
    it('should increase balance on DEPOSIT', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ balance: '100' }));

      await userService.changeBalance({
        userId: 'user-id',
        amount: '50',
        transactionType: TransactionType.DEPOSIT,
      });

      expect(userRepository.changeBalance).toHaveBeenCalledWith({
        userId: 'user-id',
        balance: '150',
      });
    });

    it('should decrease balance on WITHDRAWL', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ balance: '100' }));

      await userService.changeBalance({
        userId: 'user-id',
        amount: '40',
        transactionType: TransactionType.WITHDRAWL,
      });

      expect(userRepository.changeBalance).toHaveBeenCalledWith({
        userId: 'user-id',
        balance: '60',
      });
    });

    it('should throw ConflictException on insufficient funds', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ balance: '10' }));

      await expect(
        userService.changeBalance({
          userId: 'user-id',
          amount: '40',
          transactionType: TransactionType.WITHDRAWL,
        }),
      ).rejects.toThrow(ConflictException);
      expect(userRepository.changeBalance).not.toHaveBeenCalled();
    });
  });

  describe('applyTransactionSaved (Saga)', () => {
    it('should change balance and publish BalanceChanged COMPLETED', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ balance: '0' }));
      kafkaService.produce.mockResolvedValue(undefined);

      await userService.applyTransactionSaved({
        userId: 'user-id',
        amount: '5000',
        transactionId: 'tx-id',
        transactionType: TransactionType.DEPOSIT,
      });

      expect(userRepository.changeBalance).toHaveBeenCalledWith({
        userId: 'user-id',
        balance: '5000',
      });
      expect(kafkaService.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.BalanceChanged,
        data: {
          transactionId: 'tx-id',
          status: BalanceChanedStatus.COMPLETED,
        },
      });
    });

    it('should publish BalanceChanged FAILED when user is not found', async () => {
      userRepository.findById.mockResolvedValue(undefined);
      kafkaService.produce.mockResolvedValue(undefined);

      await userService.applyTransactionSaved({
        userId: 'unknown',
        amount: '5000',
        transactionId: 'tx-id',
        transactionType: TransactionType.WITHDRAWL,
      });

      expect(userRepository.changeBalance).not.toHaveBeenCalled();
      expect(kafkaService.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.BalanceChanged,
        data: {
          transactionId: 'tx-id',
          status: BalanceChanedStatus.FAILED,
        },
      });
    });

    it('should publish BalanceChanged FAILED on insufficient funds', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ balance: '10' }));
      kafkaService.produce.mockResolvedValue(undefined);

      await userService.applyTransactionSaved({
        userId: 'user-id',
        amount: '5000',
        transactionId: 'tx-id',
        transactionType: TransactionType.WITHDRAWL,
      });

      expect(userRepository.changeBalance).not.toHaveBeenCalled();
      expect(kafkaService.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.BalanceChanged,
        data: {
          transactionId: 'tx-id',
          status: BalanceChanedStatus.FAILED,
        },
      });
    });
  });

  describe('remove', () => {
    it('should delete Redis key and soft-delete user', async () => {
      userRepository.findById.mockResolvedValue(buildUser());

      await userService.remove('user-id');

      expect(redis.del).toHaveBeenCalledWith('ivanov');
      expect(userRepository.deleteUser).toHaveBeenCalledWith('user-id');
    });

    it('should throw NotFoundException when user is absent', async () => {
      userRepository.findById.mockResolvedValue(undefined);

      await expect(userService.remove('user-id')).rejects.toThrow(NotFoundException);
      expect(redis.del).not.toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should not expose password hash or salt', async () => {
      userRepository.findById.mockResolvedValue(buildUser());

      const dto = await userService.findOne('user-id');

      expect(dto).not.toHaveProperty('passwordHash');
      expect(dto).not.toHaveProperty('passwordSalt');
      expect(dto.login).toBe('ivanov');
    });

    it('should throw NotFoundException for a deleted user', async () => {
      userRepository.findById.mockResolvedValue(buildUser({ isDeleted: true }));

      await expect(userService.findOne('user-id')).rejects.toThrow(NotFoundException);
    });
  });
});
