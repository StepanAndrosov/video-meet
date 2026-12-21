import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  MultipartUploadRejectedError,
  StorageService,
  type UploadedPart,
} from '../../storage/storage.service.js';
import { RecordingProcessingQueue } from '../processing/recording-processing-queue.js';
import { GetRecordingQuery } from '../queries/get-recording.query.js';
import { partLayout } from '../recording-file.js';
import type { GetRecordingResponse } from '../recordings.schemas.js';
import { CompleteRecordingUploadCommand } from './complete-recording-upload.command.js';

const NOT_UPLOADING = 'The recording is not being uploaded';

@CommandHandler(CompleteRecordingUploadCommand)
export class CompleteRecordingUploadHandler implements ICommandHandler<CompleteRecordingUploadCommand> {
  private readonly logger = new Logger(CompleteRecordingUploadHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly storage: StorageService,
    private readonly processingQueue: RecordingProcessingQueue,
  ) {}

  async execute({
    meetingId,
    userId,
    parts,
  }: CompleteRecordingUploadCommand): Promise<GetRecordingResponse> {
    // 404 for anyone who may not see the meeting
    const meeting = await this.queryBus.execute(
      new GetMeetingQuery(meetingId, userId),
    );
    if (meeting.ownerId !== userId) {
      throw new ForbiddenException(
        'Only the owner of the meeting can upload its recording',
      );
    }

    const recording = await this.prisma.meetingRecording.findUnique({
      where: { meetingId },
    });
    if (!recording) {
      throw new NotFoundException('The meeting has no recording');
    }
    if (recording.status !== 'uploading' || !recording.uploadId) {
      throw new ConflictException(NOT_UPLOADING);
    }

    const size = Number(recording.size);
    const { partCount } = partLayout(size);
    if (!isEveryPart(parts, partCount)) {
      throw new BadRequestException(
        `Expected the parts 1 to ${partCount}, each once`,
      );
    }

    await this.completeInStorage(recording, parts);

    // The size declared at the start is what the row stores and the UI shows
    const stored = await this.storage.headObject(recording.storageKey);
    if (stored?.size !== size) {
      await this.discard(recording);
      throw new BadRequestException(
        `The uploaded file has ${stored?.size ?? 0} bytes instead of ${size}; upload it again`,
      );
    }

    const { count } = await this.prisma.meetingRecording.updateMany({
      where: { id: recording.id, status: 'uploading' },
      data: { status: 'uploaded', uploadId: null },
    });
    if (count === 0) {
      // Deleted while completing: do not leave its file behind
      const exists = await this.prisma.meetingRecording.findUnique({
        where: { id: recording.id },
        select: { id: true },
      });
      if (!exists) {
        await this.storage.deleteObject(recording.storageKey);
      }
      throw new ConflictException(NOT_UPLOADING);
    }

    await this.queueProcessing(recording.id);
    return this.queryBus.execute(new GetRecordingQuery(meetingId, userId));
  }

  private async completeInStorage(
    { storageKey, uploadId, size }: MeetingRecording,
    parts: UploadedPart[],
  ): Promise<void> {
    try {
      await this.storage.completeMultipartUpload(storageKey, uploadId!, parts);
    } catch (error) {
      if (!(error instanceof MultipartUploadRejectedError)) {
        throw error;
      }
      if (error.reason === 'no-such-upload') {
        // A retry after a complete whose later step failed (HEAD, database):
        // the storage already joined the parts, so the file is there.
        const stored = await this.storage.headObject(storageKey);
        if (stored?.size === Number(size)) {
          return;
        }
        throw new ConflictException(
          'The upload no longer exists; delete the recording and start again',
        );
      }
      throw new BadRequestException(
        'The storage rejected the parts: one is missing or its ETag is wrong',
      );
    }
  }

  /**
   * The upload itself succeeded, so a queue failure is not the client's
   * error: the recording stays `uploaded` and is queued at the next start.
   */
  private async queueProcessing(recordingId: string): Promise<void> {
    try {
      await this.processingQueue.enqueue(recordingId);
    } catch (error) {
      this.logger.error(
        `Could not queue the processing of ${recordingId}`,
        error,
      );
    }
  }

  /** Drops a file that does not match its row, and the row with it. */
  private async discard({ id, storageKey }: MeetingRecording): Promise<void> {
    await this.storage.deleteObject(storageKey);
    await this.prisma.meetingRecording.deleteMany({ where: { id } });
  }
}

/** Parts 1…partCount, each exactly once, in any order. */
function isEveryPart(parts: UploadedPart[], partCount: number): boolean {
  const numbers = new Set(parts.map((part) => part.partNumber));
  return (
    parts.length === partCount &&
    numbers.size === partCount &&
    [...numbers].every((n) => n >= 1 && n <= partCount)
  );
}
