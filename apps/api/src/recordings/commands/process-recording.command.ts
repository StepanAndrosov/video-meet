import { Command } from '@nestjs/cqrs';

/**
 * Processes an `uploaded` recording: `processing`, then `ready` or `failed`
 * with a reason (FR-8, FR-9). A recording that is gone or in another status
 * is left alone. When processing throws, the error propagates so that the
 * job is retried, except on the last attempt: the recording becomes `failed`.
 */
export class ProcessRecordingCommand extends Command<void> {
  constructor(
    readonly recordingId: string,
    readonly isLastAttempt: boolean,
  ) {
    super();
  }
}
