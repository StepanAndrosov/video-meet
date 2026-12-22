import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { ThrottlerException, ThrottlerStorage } from '@nestjs/throttler';
import type { Env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { checkFileType, partLayout, partSizes } from '../recording-file.js';
import { toRecordingResponse } from '../recording.mapper.js';
import type { StartRecordingUploadResponse } from '../recordings.schemas.js';
import { StartRecordingUploadCommand } from './start-recording-upload.command.js';

/**
 * Lifetime of the part URLs. A part URL only lets one write one part of this
 * upload, and a 2 GiB file on a slow link takes long, so it outlives the
 * download URLs; unfinished uploads are cleaned up after 24 hours.
 */
export const UPLOAD_URL_TTL_SECONDS = 6 * 60 * 60;

/** Uploads a user may start in `UPLOAD_START_WINDOW_MS` (NFR, `429` over it). */
export const UPLOAD_START_LIMIT = 10;
export const UPLOAD_START_WINDOW_MS = 60 * 60 * 1000;
const UPLOAD_START_THROTTLER = 'recording-upload-start';

const RECORDING_EXISTS = 'The meeting already has a recording';

@CommandHandler(StartRecordingUploadCommand)
export class StartRecordingUploadHandler implements ICommandHandler<StartRecordingUploadCommand> {
  private readonly logger = new Logger(StartRecordingUploadHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
    @Inject(ThrottlerStorage) private readonly throttler: ThrottlerStorage,
  ) {}

  async execute({
    meetingId,
    userId,
    fileName,
    mimeType,
    size,
  }: StartRecordingUploadCommand): Promise<StartRecordingUploadResponse> {
    // 404 for anyone who may not see the meeting
    const meeting = await this.queryBus.execute(
      new GetMeetingQuery(meetingId, userId),
    );
    if (meeting.ownerId !== userId) {
      throw new ForbiddenException(
        'Only the owner of the meeting can upload its recording',
      );
    }

    const type = checkFileType(fileName, mimeType);
    if (!type.ok) {
      throw new BadRequestException(type.message);
    }
    const maxSize = this.config.get('RECORDING_MAX_SIZE_BYTES', {
      infer: true,
    });
    if (size > maxSize) {
      throw new BadRequestException(
        `The file is larger than the limit of ${maxSize} bytes`,
      );
    }

    const existing = await this.prisma.meetingRecording.findUnique({
      where: { meetingId },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(RECORDING_EXISTS);
    }

    await this.countStart(userId);

    // The key is made by the server; the user's file name stays in the row
    const id = randomUUID();
    const storageKey = `meetings/${meetingId}/${id}`;
    const { uploadId } = await this.storage.createMultipartUpload(
      storageKey,
      type.mimeType,
    );

    const { partSize } = partLayout(size);
    const urlsExpireAt = new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000);
    let parts;
    let recording;
    try {
      parts = await this.storage.signUploadParts(
        storageKey,
        uploadId,
        partSizes(size),
        UPLOAD_URL_TTL_SECONDS,
      );
      recording = await this.prisma.meetingRecording.create({
        data: {
          id,
          meetingId,
          uploadedById: userId,
          fileName,
          mimeType: type.mimeType,
          size,
          storageKey,
          uploadId,
          status: 'uploading',
        },
      });
    } catch (error) {
      // Leave no unfinished upload behind; the bucket's lifecycle rule and the
      // cleanup drop it if this fails too. The error of the start wins.
      try {
        await this.storage.abortMultipartUpload(storageKey, uploadId);
      } catch {
        this.logger.warn(
          `Could not abort the multipart upload of ${storageKey} after a failed start`,
        );
      }
      // Another upload started for the meeting since the check above
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(RECORDING_EXISTS);
      }
      throw error;
    }

    return {
      recording: toRecordingResponse(recording),
      upload: { partSize, parts, urlsExpireAt: urlsExpireAt.toISOString() },
    };
  }

  /**
   * Counts a start of the user that passed every check; over the limit, 429.
   * A sliding window of one hour without a block: a refused start is not
   * counted, and each start stops counting an hour after it was made.
   */
  private async countStart(userId: string): Promise<void> {
    const { isBlocked } = await this.throttler.increment(
      `${UPLOAD_START_THROTTLER}:${userId}`,
      UPLOAD_START_WINDOW_MS,
      UPLOAD_START_LIMIT,
      0,
      UPLOAD_START_THROTTLER,
    );
    if (isBlocked) {
      throw new ThrottlerException(
        `At most ${UPLOAD_START_LIMIT} uploads can be started in an hour`,
      );
    }
  }
}
