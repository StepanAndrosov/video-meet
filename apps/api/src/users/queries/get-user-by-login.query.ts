import { Query } from '@nestjs/cqrs';
import type { User } from '../../generated/prisma/client.js';

/** The user with this login, or `null`. Includes the password hash. */
export class GetUserByLoginQuery extends Query<User | null> {
  constructor(readonly login: string) {
    super();
  }
}
