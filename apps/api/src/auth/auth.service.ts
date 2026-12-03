import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../generated/prisma/client.js';
import { LoginTakenError, UsersService } from '../users/users.service.js';
import type {
  AuthTokenResponse,
  JwtPayload,
  LoginDto,
  RegisterDto,
} from './auth.schemas.js';
import { PasswordHasher } from './password-hasher.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwt: JwtService,
  ) {}

  async register({ login, password }: RegisterDto): Promise<AuthTokenResponse> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      const user = await this.users.create({ login, passwordHash });
      return this.issueToken(user);
    } catch (error) {
      if (error instanceof LoginTakenError) {
        throw new ConflictException('Login is already taken');
      }
      throw error;
    }
  }

  async login({ login, password }: LoginDto): Promise<AuthTokenResponse> {
    const user = await this.users.findByLogin(login);
    const valid = await this.passwordHasher.verify(
      password,
      user?.passwordHash,
    );
    if (!user || !valid) {
      throw new UnauthorizedException('Invalid login or password');
    }
    return this.issueToken(user);
  }

  private async issueToken(user: User): Promise<AuthTokenResponse> {
    const payload: JwtPayload = { sub: user.id, login: user.login };
    return { accessToken: await this.jwt.signAsync(payload) };
  }
}
