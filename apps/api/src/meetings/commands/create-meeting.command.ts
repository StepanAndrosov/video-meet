import { Command } from '@nestjs/cqrs';
import type { MeetingResponse } from '../meetings.schemas.js';

/** Fails with 400 when a participant does not exist. */
export class CreateMeetingCommand extends Command<MeetingResponse> {
  constructor(
    readonly ownerId: string,
    readonly title: string,
    /** ISO 8601 with a time zone */
    readonly date: string,
    /** Ids of the invited users */
    readonly participants: string[],
  ) {
    super();
  }
}
