import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { REDIS_TOKEN } from '../../config/redis/redis.constant';
import { InternalAccountService } from '../../internal/account/account.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let accountService: jest.Mocked<InternalAccountService>;
  let jwtService: jest.Mocked<JwtService>;
  let redis: { get: jest.Mock; set: jest.Mock };

  const config = {
    JWT_ALG: 'HS256',
    JWT_ACCESS_SECRET: 'accessSecret',
    JWT_ACCESS_EXP: '1h',
    JWT_REFRESH_SECRET: 'refreshSecret',
    JWT_REFRESH_EXP: '24h',
  };

  beforeEach(async () => {
    redis = {
      get: jest.fn(),
      set: jest.fn().mockResolvedValue('OK'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: REDIS_TOKEN, useValue: redis },
        {
          provide: InternalAccountService,
          useValue: {
            verification: jest.fn(),
            getUsersByFilter: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn(),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => config[key]),
          },
        },
      ],
    }).compile();

    authService = module.get(AuthService);
    accountService = module.get(InternalAccountService);
    jwtService = module.get(JwtService);
  });

  afterEach(() => {
    jest.resetAllMocks();
  });

  describe('login', () => {
    it('should throw UnauthorizedException on wrong password', async () => {
      accountService.verification.mockResolvedValue(false);

      await expect(authService.login({ login: 'ivanov', password: 'wrong' })).rejects.toThrow(UnauthorizedException);
      expect(redis.get).not.toHaveBeenCalled();
    });

    it('should take userId from Redis cache and sign a token pair', async () => {
      accountService.verification.mockResolvedValue(true);
      redis.get.mockResolvedValue('cached-user-id');
      jwtService.sign.mockReturnValueOnce('access-token').mockReturnValueOnce('refresh-token');

      const result = await authService.login({
        login: 'ivanov',
        password: 'S7tvZsVm1q',
      });

      expect(result).toEqual({
        access: 'access-token',
        refresh: 'refresh-token',
      });
      expect(accountService.getUsersByFilter).not.toHaveBeenCalled();
      expect(jwtService.sign).toHaveBeenNthCalledWith(
        1,
        { login: 'ivanov', userId: 'cached-user-id' },
        {
          secret: 'accessSecret',
          algorithm: 'HS256',
          expiresIn: '1h',
        },
      );
      expect(jwtService.sign).toHaveBeenNthCalledWith(
        2,
        { login: 'ivanov', userId: 'cached-user-id' },
        {
          secret: 'refreshSecret',
          algorithm: 'HS256',
          expiresIn: '24h',
        },
      );
    });

    it('should fetch userId from Account and cache it in Redis on cache miss', async () => {
      accountService.verification.mockResolvedValue(true);
      redis.get.mockResolvedValue(null);
      accountService.getUsersByFilter.mockResolvedValue({
        items: [{ userId: 'db-user-id', login: 'ivanov' } as never],
        total: 1,
      });
      jwtService.sign.mockReturnValue('token');

      await authService.login({ login: 'ivanov', password: 'S7tvZsVm1q' });

      expect(accountService.getUsersByFilter).toHaveBeenCalledWith({
        login: 'ivanov',
      });
      expect(redis.set).toHaveBeenCalledWith('ivanov', 'db-user-id');
      expect(jwtService.sign).toHaveBeenCalledWith({ login: 'ivanov', userId: 'db-user-id' }, expect.anything());
    });

    it('should throw NotFoundException if Account returns no users', async () => {
      accountService.verification.mockResolvedValue(true);
      redis.get.mockResolvedValue(null);
      accountService.getUsersByFilter.mockResolvedValue({
        items: [],
        total: 0,
      });

      await expect(authService.login({ login: 'ivanov', password: 'S7tvZsVm1q' })).rejects.toThrow(NotFoundException);
      expect(redis.set).not.toHaveBeenCalled();
    });
  });

  describe('refreshToken', () => {
    it('should throw UnauthorizedException for an invalid token', async () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('jwt malformed');
      });

      await expect(authService.refreshToken({ refresh: 'bad-token' })).rejects.toThrow(UnauthorizedException);
      expect(accountService.getUsersByFilter).not.toHaveBeenCalled();
    });

    it('should re-issue a token pair for an existing user', async () => {
      jwtService.verify.mockReturnValue({ userId: 'user-id', login: 'ivanov' });
      accountService.getUsersByFilter.mockResolvedValue({
        items: [{ userId: 'user-id', login: 'ivanov' } as never],
        total: 1,
      });
      jwtService.sign.mockReturnValueOnce('new-access').mockReturnValueOnce('new-refresh');

      const result = await authService.refreshToken({ refresh: 'good-token' });

      expect(result).toEqual({ access: 'new-access', refresh: 'new-refresh' });
      expect(jwtService.verify).toHaveBeenCalledWith('good-token', {
        secret: 'refreshSecret',
        algorithms: ['HS256'],
      });
    });

    it('should throw NotFoundException if the user was deleted', async () => {
      jwtService.verify.mockReturnValue({ userId: 'user-id', login: 'ivanov' });
      accountService.getUsersByFilter.mockResolvedValue({
        items: [],
        total: 0,
      });

      await expect(authService.refreshToken({ refresh: 'good-token' })).rejects.toThrow(NotFoundException);
    });
  });
});
