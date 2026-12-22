import { Processor, WorkerHost } from '@nestjs/bullmq';
import { CommandBus } from '@nestjs/cqrs';
import type { Job } from 'bullmq';
import { ProcessRecordingCommand } from '../commands/process-recording.command.js';
import {
  type ProcessRecordingJobData,
  RECORDING_PROCESSING_QUEUE,
} from './recording-processing.constants.js';

/** BullMQ worker of the processing queue; the work is ProcessRecordingCommand. */
@Processor(RECORDING_PROCESSING_QUEUE)
export class RecordingProcessingConsumer extends WorkerHost {
  constructor(private readonly commandBus: CommandBus) {
    super();
  }

  async process(job: Job<ProcessRecordingJobData>): Promise<void> {
    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await this.commandBus.execute(
      new ProcessRecordingCommand(job.data.recordingId, isLastAttempt),
    );
  }
}
