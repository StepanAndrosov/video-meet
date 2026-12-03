import { Command } from '@nestjs/cqrs';
import type { User } from '../../generated/prisma/client.js';

/** Creates a user. Fails with `LoginTakenError` when the login exists. */
export class CreateUserCommand extends Command<User> {
  constructor(
    readonly login: string,
    readonly passwordHash: string,
  ) {
    super();
  }
}
