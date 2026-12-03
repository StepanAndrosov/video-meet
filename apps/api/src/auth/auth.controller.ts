import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  type AuthTokenResponse,
  type LoginDto,
  loginSchema,
  type RegisterDto,
  registerSchema,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  register(
    @Body({ schema: registerSchema }) body: RegisterDto,
  ): Promise<AuthTokenResponse> {
    return this.authService.register(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body({ schema: loginSchema }) body: LoginDto,
  ): Promise<AuthTokenResponse> {
    return this.authService.login(body);
  }
}
