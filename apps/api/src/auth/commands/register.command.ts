import { Command } from '@nestjs/cqrs';
import type { AuthTokenResponse } from '../auth.schemas.js';

/** Creates a user and signs them in. Fails with 409 when the login is taken. */
export class RegisterCommand extends Command<AuthTokenResponse> {
  constructor(
    readonly login: string,
    readonly password: string,
  ) {
    super();
  }
}
