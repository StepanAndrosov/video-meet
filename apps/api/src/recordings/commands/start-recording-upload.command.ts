import { Command } from '@nestjs/cqrs';
import type { StartRecordingUploadResponse } from '../recordings.schemas.js';

/**
 * Starts the upload of a meeting's recording: 404 when the user may not see
 * the meeting, 403 when they are not its owner, 400 on a file of a wrong type
 * or too large, 409 when the meeting already has a recording.
 */
export class StartRecordingUploadCommand extends Command<StartRecordingUploadResponse> {
  constructor(
    readonly meetingId: string,
    readonly userId: string,
    readonly fileName: string,
    readonly mimeType: string,
    readonly size: number,
  ) {
    super();
  }
}
