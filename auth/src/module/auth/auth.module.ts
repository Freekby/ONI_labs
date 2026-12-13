import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { InternalAccountModule } from 'src/internal/account/account.module';
import { RedisModule } from 'src/config/redis/redis.module';

@Module({
  imports: [InternalAccountModule, JwtModule, RedisModule],
  controllers: [AuthController],
  providers: [AuthService],
})
export class AuthModule {}
