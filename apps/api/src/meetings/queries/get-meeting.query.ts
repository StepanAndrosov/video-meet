import { Query } from '@nestjs/cqrs';
import type { MeetingResponse } from '../meetings.schemas.js';

/** Fails with 404 also when the user may not see the meeting. */
export class GetMeetingQuery extends Query<MeetingResponse> {
  constructor(
    readonly id: string,
    readonly userId: string,
  ) {
    super();
  }
}
