import { ConflictException } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { CreateUserCommand } from '../../users/commands/create-user.command.js';
import { LoginTakenError } from '../../users/users.errors.js';
import { AccessTokenIssuer } from '../access-token-issuer.js';
import type { AuthTokenResponse } from '../auth.schemas.js';
import { PasswordHasher } from '../password-hasher.js';
import { RegisterCommand } from './register.command.js';

@CommandHandler(RegisterCommand)
export class RegisterHandler implements ICommandHandler<RegisterCommand> {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: AccessTokenIssuer,
  ) {}

  async execute({
    login,
    password,
  }: RegisterCommand): Promise<AuthTokenResponse> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      const user = await this.commandBus.execute(
        new CreateUserCommand(login, passwordHash),
      );
      return await this.tokens.issue(user);
    } catch (error) {
      if (error instanceof LoginTakenError) {
        throw new ConflictException('Login is already taken');
      }
      throw error;
    }
  }
}
