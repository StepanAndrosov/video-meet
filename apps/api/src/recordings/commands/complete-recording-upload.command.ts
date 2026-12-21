import { Command } from '@nestjs/cqrs';
import type { UploadedPart } from '../../storage/storage.service.js';
import type { GetRecordingResponse } from '../recordings.schemas.js';

/**
 * Completes the upload of a meeting's recording, which becomes `uploaded`
 * and is queued for processing:
 * 404 when the user may not see the meeting or it has no recording, 403 when
 * they are not its owner, 409 when the upload is no longer in progress, 400
 * when the parts or the size of the file do not match.
 */
export class CompleteRecordingUploadCommand extends Command<GetRecordingResponse> {
  constructor(
    readonly meetingId: string,
    readonly userId: string,
    readonly parts: UploadedPart[],
  ) {
    super();
  }
}
