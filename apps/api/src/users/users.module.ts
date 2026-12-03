import { Module } from '@nestjs/common';
import { CreateUserHandler } from './commands/create-user.handler.js';
import { GetUserByLoginHandler } from './queries/get-user-by-login.handler.js';
import { UsersExistHandler } from './queries/users-exist.handler.js';

/**
 * Exports nothing: other modules send its commands and queries through
 * `CommandBus` / `QueryBus`.
 */
@Module({
  providers: [CreateUserHandler, GetUserByLoginHandler, UsersExistHandler],
})
export class UsersModule {}
