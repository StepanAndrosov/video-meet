import { Command } from '@nestjs/cqrs';

/**
 * Cancels the upload of a meeting's recording or deletes the recording, with
 * its file: 404 when the user may not see the meeting or it has no recording,
 * 403 when they are not its owner.
 */
export class DeleteRecordingCommand extends Command<void> {
  constructor(
    readonly meetingId: string,
    readonly userId: string,
  ) {
    super();
  }
}
