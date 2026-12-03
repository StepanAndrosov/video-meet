import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import {
  type AuthTokenResponse,
  type LoginDto,
  loginSchema,
  type RegisterDto,
  registerSchema,
} from './auth.schemas.js';
import { LoginCommand } from './commands/login.command.js';
import { RegisterCommand } from './commands/register.command.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly commandBus: CommandBus) {}

  @Post('register')
  register(
    @Body({ schema: registerSchema }) { login, password }: RegisterDto,
  ): Promise<AuthTokenResponse> {
    return this.commandBus.execute(new RegisterCommand(login, password));
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body({ schema: loginSchema }) { login, password }: LoginDto,
  ): Promise<AuthTokenResponse> {
    return this.commandBus.execute(new LoginCommand(login, password));
  }
}
