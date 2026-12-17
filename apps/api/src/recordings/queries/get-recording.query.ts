import { Query } from '@nestjs/cqrs';
import type { GetRecordingResponse } from '../recordings.schemas.js';

/** Fails with 404 when the user may not see the meeting. */
export class GetRecordingQuery extends Query<GetRecordingResponse> {
  constructor(
    readonly meetingId: string,
    readonly userId: string,
  ) {
    super();
  }
}
