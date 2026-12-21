import { InjectQueue } from '@nestjs/bullmq';
import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import {
  CLEAN_UP_STALE_UPLOADS_JOB,
  RECORDING_CLEANUP_QUEUE,
  STALE_UPLOAD_CLEANUP_EVERY_MS,
  STALE_UPLOAD_CLEANUP_SCHEDULER,
} from './stale-upload-cleanup.constants.js';

/**
 * At start, makes sure the hourly cleanup job scheduler exists in Redis.
 * Upserting is idempotent: every instance does it, one scheduler remains.
 */
@Injectable()
export class StaleUploadCleanupScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(StaleUploadCleanupScheduler.name);

  constructor(
    @InjectQueue(RECORDING_CLEANUP_QUEUE) private readonly queue: Queue,
  ) {}

  onApplicationBootstrap(): void {
    // Not awaited: with Redis down this waits for it, and the API must start
    void this.schedule();
  }

  private async schedule(): Promise<void> {
    try {
      await this.queue.upsertJobScheduler(
        STALE_UPLOAD_CLEANUP_SCHEDULER,
        { every: STALE_UPLOAD_CLEANUP_EVERY_MS },
        {
          name: CLEAN_UP_STALE_UPLOADS_JOB,
          opts: { removeOnComplete: true, removeOnFail: 100 },
        },
      );
    } catch (error) {
      this.logger.error(
        'Could not schedule the cleanup of stale uploads',
        error,
      );
    }
  }
}
