import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/application.config';
import { AuthModule } from './module/auth/auth.module';
import { InternalAccountModule } from './internal/account/account.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    AuthModule,
    InternalAccountModule,
  ],
})
export class AppModule {}
