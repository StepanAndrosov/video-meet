import { Command } from '@nestjs/cqrs';
import type { ProfileResponse } from '../users.schemas.js';

/**
 * Changes the user's display name; an empty name clears it. Fails with `401`
 * when the user no longer exists.
 */
export class UpdateProfileCommand extends Command<ProfileResponse> {
  constructor(
    readonly userId: string,
    readonly name: string,
  ) {
    super();
  }
}
