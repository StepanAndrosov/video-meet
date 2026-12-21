import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { CleanUpStaleUploadsCommand } from '../commands/clean-up-stale-uploads.command.js';
import { RECORDING_CLEANUP_QUEUE } from './stale-upload-cleanup.constants.js';

/**
 * BullMQ worker of the cleanup queue; the work is CleanUpStaleUploadsCommand.
 * The scheduler makes one job per run, so with several API instances the
 * cleanup still runs once.
 */
@Processor(RECORDING_CLEANUP_QUEUE)
export class StaleUploadCleanupConsumer extends WorkerHost {
  private readonly logger = new Logger(StaleUploadCleanupConsumer.name);

  constructor(private readonly commandBus: CommandBus) {
    super();
  }

  async process(): Promise<void> {
    const dropped = await this.commandBus.execute(
      new CleanUpStaleUploadsCommand(),
    );
    if (dropped > 0) {
      this.logger.log(`Dropped ${dropped} abandoned upload(s)`);
    }
  }
}
