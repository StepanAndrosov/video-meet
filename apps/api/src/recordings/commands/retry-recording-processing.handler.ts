import {
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RecordingProcessingQueue } from '../processing/recording-processing-queue.js';
import { GetRecordingQuery } from '../queries/get-recording.query.js';
import type { GetRecordingResponse } from '../recordings.schemas.js';
import { RetryRecordingProcessingCommand } from './retry-recording-processing.command.js';

const NOT_FAILED = 'Only a recording whose processing failed can be retried';

@CommandHandler(RetryRecordingProcessingCommand)
export class RetryRecordingProcessingHandler implements ICommandHandler<RetryRecordingProcessingCommand> {
  private readonly logger = new Logger(RetryRecordingProcessingHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly processingQueue: RecordingProcessingQueue,
  ) {}

  async execute({
    meetingId,
    userId,
  }: RetryRecordingProcessingCommand): Promise<GetRecordingResponse> {
    // 404 for anyone who may not see the meeting
    const meeting = await this.queryBus.execute(
      new GetMeetingQuery(meetingId, userId),
    );
    if (meeting.ownerId !== userId) {
      throw new ForbiddenException(
        'Only the owner of the meeting can retry the processing of its recording',
      );
    }

    const recording = await this.prisma.meetingRecording.findUnique({
      where: { meetingId },
      select: { id: true },
    });
    if (!recording) {
      throw new NotFoundException('The meeting has no recording');
    }

    // Only from `failed`, checked in the update itself: two retries at once
    // queue the recording once, and the other one gets 409
    const { count } = await this.prisma.meetingRecording.updateMany({
      where: { id: recording.id, status: 'failed' },
      data: { status: 'uploaded', error: null },
    });
    if (count === 0) {
      throw new ConflictException(NOT_FAILED);
    }

    await this.queueProcessing(recording.id);
    return this.queryBus.execute(new GetRecordingQuery(meetingId, userId));
  }

  /**
   * As after an upload: a queue failure leaves the recording `uploaded`, and
   * it is queued at the next start (RecordingProcessingRecovery).
   */
  private async queueProcessing(recordingId: string): Promise<void> {
    try {
      await this.processingQueue.enqueue(recordingId, { retry: true });
    } catch (error) {
      this.logger.error(
        `Could not queue the processing of ${recordingId}`,
        error,
      );
    }
  }
}
