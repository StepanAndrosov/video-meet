/**
 * Puts recordings into the processing queue. Handlers depend on this class,
 * not on BullMQ, so their unit tests need no Redis; it is also the
 * injection token.
 */
export abstract class RecordingProcessingQueue {
  /**
   * Adds a processing job for the recording. Idempotent: the job's id is the
   * recording's id, so a recording already waiting or being processed is not
   * added twice.
   *
   * `retry`: a retry after `failed` gets a job id of its own. The job that
   * wrote `failed` may still exist (it is removed only after it returns), and
   * a job with the same id would not be added.
   */
  abstract enqueue(
    recordingId: string,
    options?: { retry?: boolean },
  ): Promise<void>;
}
