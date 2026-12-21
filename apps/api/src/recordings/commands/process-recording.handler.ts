import { Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type ProcessingOutcome,
  RecordingProcessor,
} from '../processing/recording-processor.js';
import { ProcessRecordingCommand } from './process-recording.command.js';

/** Statuses a processing job may start from; `processing` after a crash. */
const PROCESSABLE = ['uploaded', 'processing'] as const;

@CommandHandler(ProcessRecordingCommand)
export class ProcessRecordingHandler implements ICommandHandler<ProcessRecordingCommand> {
  private readonly logger = new Logger(ProcessRecordingHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly processor: RecordingProcessor,
  ) {}

  async execute({
    recordingId,
    isLastAttempt,
  }: ProcessRecordingCommand): Promise<void> {
    const recording = await this.prisma.meetingRecording.findUnique({
      where: { id: recordingId },
    });
    if (!recording) {
      return; // Deleted after it was queued
    }

    const { count } = await this.prisma.meetingRecording.updateMany({
      where: { id: recordingId, status: { in: [...PROCESSABLE] } },
      data: { status: 'processing', error: null },
    });
    if (count === 0) {
      return; // Already processed, or not uploaded yet
    }

    let outcome: ProcessingOutcome;
    try {
      outcome = await this.processor.process(recording);
    } catch (error) {
      if (!isLastAttempt) {
        throw error;
      }
      this.logger.error(`Processing of ${recordingId} failed`, error);
      outcome = {
        status: 'failed',
        reason: 'Processing could not finish; try again later',
      };
    }

    // Only a recording still in `processing`: one deleted meanwhile stays gone
    await this.prisma.meetingRecording.updateMany({
      where: { id: recordingId, status: 'processing' },
      data:
        outcome.status === 'ready'
          ? { status: 'ready', error: null }
          : { status: 'failed', error: outcome.reason },
    });
  }
}
