import { randomUUID } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  PROCESS_RECORDING_JOB,
  type ProcessRecordingJobData,
  RECORDING_PROCESSING_QUEUE,
} from './recording-processing.constants.js';
import { RecordingProcessingQueue } from './recording-processing-queue.js';

/** Attempts of a job whose processing throws (the storage is down, say). */
export const PROCESSING_ATTEMPTS = 3;

@Injectable()
export class BullRecordingProcessingQueue extends RecordingProcessingQueue {
  constructor(
    @InjectQueue(RECORDING_PROCESSING_QUEUE)
    private readonly queue: Queue<ProcessRecordingJobData>,
  ) {
    super();
  }

  async enqueue(
    recordingId: string,
    { retry = false }: { retry?: boolean } = {},
  ): Promise<void> {
    await this.queue.add(
      PROCESS_RECORDING_JOB,
      { recordingId },
      {
        // BullMQ job ids may not contain ':'
        jobId: retry ? `${recordingId}-retry-${randomUUID()}` : recordingId,
        attempts: PROCESSING_ATTEMPTS,
        backoff: { type: 'exponential', delay: 1000 },
        // A finished job is dropped, so the same recording can be queued again
        // (recovery at start, a later retry); the result lives in the row.
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }
}
