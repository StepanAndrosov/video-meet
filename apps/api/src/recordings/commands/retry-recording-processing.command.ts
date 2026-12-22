import { Command } from '@nestjs/cqrs';
import type { GetRecordingResponse } from '../recordings.schemas.js';

/**
 * Queues a `failed` recording for processing again (FR-10): it becomes
 * `uploaded` without its error. 404 when the user may not see the meeting or
 * it has no recording, 403 when they are not its owner, 409 when the
 * recording is not `failed`.
 */
export class RetryRecordingProcessingCommand extends Command<GetRecordingResponse> {
  constructor(
    readonly meetingId: string,
    readonly userId: string,
  ) {
    super();
  }
}
