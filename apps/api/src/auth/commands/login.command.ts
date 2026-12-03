import { Command } from '@nestjs/cqrs';
import type { AuthTokenResponse } from '../auth.schemas.js';

/**
 * Checks the credentials and issues an access token. A command rather than a
 * query: it is an action of the client (`POST`) and its result is new each time.
 * Fails with 401 on a wrong login or password.
 */
export class LoginCommand extends Command<AuthTokenResponse> {
  constructor(
    readonly login: string,
    readonly password: string,
  ) {
    super();
  }
}
