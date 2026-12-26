import { Query } from '@nestjs/cqrs';
import type { ProfileResponse } from '../users.schemas.js';

/** The user's own profile. Fails with `401` when the user no longer exists. */
export class GetProfileQuery extends Query<ProfileResponse> {
  constructor(readonly userId: string) {
    super();
  }
}
