import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { JwtPayload } from '../auth/auth.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { UpdateProfileCommand } from './commands/update-profile.command.js';
import { GetProfileQuery } from './queries/get-profile.query.js';
import {
  type ProfileResponse,
  type UpdateProfileDto,
  updateProfileSchema,
} from './users.schemas.js';

/** The current user only: whose profile it is comes from the token. */
@Controller('users/me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  getProfile(@CurrentUser() user: JwtPayload): Promise<ProfileResponse> {
    return this.queryBus.execute(new GetProfileQuery(user.sub));
  }

  @Patch()
  updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body({ schema: updateProfileSchema }) { name }: UpdateProfileDto,
  ): Promise<ProfileResponse> {
    return this.commandBus.execute(new UpdateProfileCommand(user.sub, name));
  }
}
