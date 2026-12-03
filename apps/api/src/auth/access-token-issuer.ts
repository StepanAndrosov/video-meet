import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '../generated/prisma/client.js';
import type { AuthTokenResponse, JwtPayload } from './auth.schemas.js';

@Injectable()
export class AccessTokenIssuer {
  constructor(private readonly jwt: JwtService) {}

  async issue(user: Pick<User, 'id' | 'login'>): Promise<AuthTokenResponse> {
    const payload: JwtPayload = { sub: user.id, login: user.login };
    return { accessToken: await this.jwt.signAsync(payload) };
  }
}
