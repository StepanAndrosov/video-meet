import { Command } from '@nestjs/cqrs';

/**
 * Drops the recordings left `uploading` for longer than
 * `RECORDING_STALE_UPLOAD_HOURS` (FR-19): the row, then the uploaded parts.
 * Resolves to the number of recordings dropped.
 */
export class CleanUpStaleUploadsCommand extends Command<number> {
  /** `now` is the moment the age is counted from; tests pass their own. */
  constructor(readonly now: Date = new Date()) {
    super();
  }
}
