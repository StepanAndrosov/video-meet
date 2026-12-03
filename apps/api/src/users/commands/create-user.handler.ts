import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { Prisma, type User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { LoginTakenError } from '../users.errors.js';
import { CreateUserCommand } from './create-user.command.js';

@CommandHandler(CreateUserCommand)
export class CreateUserHandler implements ICommandHandler<CreateUserCommand> {
  constructor(private readonly prisma: PrismaService) {}

  async execute({ login, passwordHash }: CreateUserCommand): Promise<User> {
    try {
      return await this.prisma.user.create({ data: { login, passwordHash } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new LoginTakenError(login);
      }
      throw error;
    }
  }
}
