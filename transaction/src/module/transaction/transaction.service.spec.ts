import { Test, TestingModule } from '@nestjs/testing';
import { mock } from 'jest-mock-extended';
import { BadRequestException } from '@nestjs/common';
import { TransactionService } from './transaction.service';
import { TransactionRepository } from './transaction.repository';
import { KafkaService } from '../../config/kafka/kafka.service';
import { BalanceChanedStatus, EventNameEnum, TransactionStatus, TransactionType } from './transaction.types';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { TransactionEntity } from './entities/transaction.entity';

describe('TransactionService', () => {
  let transactionService: TransactionService;
  let kafkaService: KafkaService;
  let transactionRepository: TransactionRepository;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: TransactionRepository,
          useValue: {
            createTransaction: jest.fn(),
            updateStatus: jest.fn(),
            findById: jest.fn(),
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

    transactionService = module.get(TransactionService);
    transactionRepository = module.get(TransactionRepository);
    kafkaService = module.get(KafkaService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('create', () => {
    it('should create transaction and publish TransactionSaved (DEPOSIT)', async () => {
      const createTransactionDto: CreateTransactionDto = {
        amount: '100',
        userId: 'userId',
        transactionType: TransactionType.DEPOSIT,
      };

      const createdTransaction: TransactionEntity = {
        id: 'id',
        amount: '100',
        userId: 'userId',
        type: TransactionType.DEPOSIT,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      jest.spyOn(transactionRepository, 'createTransaction').mockResolvedValue(createdTransaction);
      jest.spyOn(kafkaService, 'produce').mockResolvedValue(undefined);

      await transactionService.create(createTransactionDto);

      expect(transactionRepository.createTransaction).toHaveBeenCalledWith({
        userId: createTransactionDto.userId,
        amount: createTransactionDto.amount,
        type: createTransactionDto.transactionType,
      });
      expect(kafkaService.produce).toHaveBeenCalledWith({
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: createTransactionDto.userId,
          amount: createTransactionDto.amount,
          transactionId: createdTransaction.id,
          transactionType: createTransactionDto.transactionType,
        },
      });
    });

    it('should throw BadRequest when TRANSFER has no recipient', async () => {
      const dto: CreateTransactionDto = {
        amount: '100',
        userId: 'userId',
        transactionType: TransactionType.TRANSFER,
      };

      await expect(transactionService.create(dto)).rejects.toThrow(BadRequestException);
      expect(transactionRepository.createTransaction).not.toHaveBeenCalled();
      expect(kafkaService.produce).not.toHaveBeenCalled();
    });

    it('should create two records and publish two events for TRANSFER', async () => {
      const dto: CreateTransactionDto = {
        amount: '100',
        userId: 'sender',
        recipient: 'recipient',
        transactionType: TransactionType.TRANSFER,
      };

      const withdraw: TransactionEntity = {
        id: 'withdraw-id',
        amount: '-100',
        userId: 'sender',
        type: TransactionType.TRANSFER,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      const deposit: TransactionEntity = {
        id: 'deposit-id',
        amount: '100',
        userId: 'recipient',
        type: TransactionType.TRANSFER,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const createSpy = jest.spyOn(transactionRepository, 'createTransaction').mockResolvedValueOnce(withdraw).mockResolvedValueOnce(deposit);
      const produceSpy = jest.spyOn(kafkaService, 'produce').mockResolvedValue(undefined);

      await transactionService.create(dto);

      expect(createSpy).toHaveBeenCalledTimes(2);
      expect(createSpy).toHaveBeenNthCalledWith(1, {
        userId: 'sender',
        amount: '-100',
        type: TransactionType.TRANSFER,
      });
      expect(createSpy).toHaveBeenNthCalledWith(2, {
        userId: 'recipient',
        amount: '100',
        type: TransactionType.TRANSFER,
      });
      expect(produceSpy).toHaveBeenCalledTimes(2);
      expect(produceSpy).toHaveBeenNthCalledWith(1, {
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: 'sender',
          amount: '100',
          transactionId: 'withdraw-id',
          transactionType: TransactionType.WITHDRAWL,
        },
      });
      expect(produceSpy).toHaveBeenNthCalledWith(2, {
        eventName: EventNameEnum.TransactionSaved,
        data: {
          userId: 'recipient',
          amount: '100',
          transactionId: 'deposit-id',
          transactionType: TransactionType.DEPOSIT,
        },
      });
    });
  });

  describe('updateStatus', () => {
    it('should set COMPLETED when Account reports COMPLETED', async () => {
      const updateSpy = jest.spyOn(transactionRepository, 'updateStatus').mockResolvedValue(undefined);

      await transactionService.updateStatus({
        transactionId: 'id',
        status: BalanceChanedStatus.COMPLETED,
      });

      expect(updateSpy).toHaveBeenCalledWith('id', TransactionStatus.COMPLETED);
    });

    it('should set FAILED when Account reports FAILED', async () => {
      const updateSpy = jest.spyOn(transactionRepository, 'updateStatus').mockResolvedValue(undefined);

      await transactionService.updateStatus({
        transactionId: 'id',
        status: BalanceChanedStatus.FAILED,
      });

      expect(updateSpy).toHaveBeenCalledWith('id', TransactionStatus.FAILED);
    });
  });

  describe('getTransaction', () => {
    it('should return TransactionDto built from entity', async () => {
      const entity = mock<TransactionEntity>({
        id: 'id',
        userId: 'userId',
        amount: '100',
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.COMPLETED,
        createdAt: new Date('2024-01-01T00:00:00.000Z'),
        updatedAt: new Date('2024-01-01T00:00:00.000Z'),
      });
      jest.spyOn(transactionRepository, 'findById').mockResolvedValue(entity);

      const dto = await transactionService.getTransaction('id');

      expect(dto.id).toBe('id');
      expect(dto.userId).toBe('userId');
      expect(dto.status).toBe(TransactionStatus.COMPLETED);
    });
  });
});
