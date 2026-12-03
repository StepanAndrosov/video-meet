import { Query } from '@nestjs/cqrs';
import type { MeetingResponse } from '../meetings.schemas.js';

/** Meetings the user owns or is invited to, earliest first. */
export class GetMeetingsQuery extends Query<MeetingResponse[]> {
  constructor(readonly userId: string) {
    super();
  }
}
