import { UnauthorizedException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { GetUserByLoginQuery } from '../../users/queries/get-user-by-login.query.js';
import { AccessTokenIssuer } from '../access-token-issuer.js';
import type { AuthTokenResponse } from '../auth.schemas.js';
import { PasswordHasher } from '../password-hasher.js';
import { LoginCommand } from './login.command.js';

@CommandHandler(LoginCommand)
export class LoginHandler implements ICommandHandler<LoginCommand> {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokens: AccessTokenIssuer,
  ) {}

  async execute({ login, password }: LoginCommand): Promise<AuthTokenResponse> {
    const user = await this.queryBus.execute(new GetUserByLoginQuery(login));
    // Verifies against a dummy hash when there is no user, so that an unknown
    // login takes as long as a wrong password.
    const valid = await this.passwordHasher.verify(
      password,
      user?.passwordHash,
    );
    if (!user || !valid) {
      throw new UnauthorizedException('Invalid login or password');
    }
    return this.tokens.issue(user);
  }
}
