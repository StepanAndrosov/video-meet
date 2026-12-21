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
   */
  abstract enqueue(recordingId: string): Promise<void>;
}
