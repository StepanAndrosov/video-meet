import { Injectable } from '@nestjs/common';
import { Prisma, type User } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export class LoginTakenError extends Error {
  constructor(login: string) {
    super(`Login "${login}" is already taken`);
    this.name = 'LoginTakenError';
  }
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findByLogin(login: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { login } });
  }

  /** Throws `LoginTakenError` when the login already exists. */
  async create(data: { login: string; passwordHash: string }): Promise<User> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new LoginTakenError(data.login);
      }
      throw error;
    }
  }
}
