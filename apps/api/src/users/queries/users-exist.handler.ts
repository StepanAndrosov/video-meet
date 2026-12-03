import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersExistQuery } from './users-exist.query.js';

@QueryHandler(UsersExistQuery)
export class UsersExistHandler implements IQueryHandler<UsersExistQuery> {
  constructor(private readonly prisma: PrismaService) {}

  async execute({ ids }: UsersExistQuery): Promise<boolean> {
    if (ids.length === 0) {
      return true;
    }
    const found = await this.prisma.user.count({ where: { id: { in: ids } } });
    return found === ids.length;
  }
}
