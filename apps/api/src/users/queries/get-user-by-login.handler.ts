import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GetUserByLoginQuery } from './get-user-by-login.query.js';

@QueryHandler(GetUserByLoginQuery)
export class GetUserByLoginHandler implements IQueryHandler<GetUserByLoginQuery> {
  constructor(private readonly prisma: PrismaService) {}

  execute({ login }: GetUserByLoginQuery): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { login } });
  }
}
