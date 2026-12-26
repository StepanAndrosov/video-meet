import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CreateUserHandler } from './commands/create-user.handler.js';
import { UpdateProfileHandler } from './commands/update-profile.handler.js';
import { GetProfileHandler } from './queries/get-profile.handler.js';
import { GetUserByLoginHandler } from './queries/get-user-by-login.handler.js';
import { UsersExistHandler } from './queries/users-exist.handler.js';
import { UsersController } from './users.controller.js';

/**
 * Exports nothing: other modules send its commands and queries through
 * `CommandBus` / `QueryBus`.
 */
@Module({
  imports: [AuthModule],
  controllers: [UsersController],
  providers: [
    CreateUserHandler,
    UpdateProfileHandler,
    GetProfileHandler,
    GetUserByLoginHandler,
    UsersExistHandler,
  ],
})
export class UsersModule {}
