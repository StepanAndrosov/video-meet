import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, type JwtSignOptions } from '@nestjs/jwt';
import type { Env } from '../config/env.js';
import { AccessTokenIssuer } from './access-token-issuer.js';
import { AuthController } from './auth.controller.js';
import { LoginHandler } from './commands/login.handler.js';
import { RegisterHandler } from './commands/register.handler.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PasswordHasher } from './password-hasher.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const expiresIn = config.get('JWT_EXPIRES_IN', { infer: true });
        return {
          secret: config.get('JWT_SECRET', { infer: true }),
          signOptions: {
            algorithm: 'HS256',
            // A bare number means seconds
            expiresIn: (/^\d+$/.test(expiresIn)
              ? Number(expiresIn)
              : expiresIn) as JwtSignOptions['expiresIn'],
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    RegisterHandler,
    LoginHandler,
    AccessTokenIssuer,
    PasswordHasher,
    JwtAuthGuard,
  ],
  // Modules that use JwtAuthGuard import AuthModule
  exports: [JwtModule, JwtAuthGuard],
})
export class AuthModule {}
