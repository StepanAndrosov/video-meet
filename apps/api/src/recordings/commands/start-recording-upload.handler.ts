import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import type { Env } from '../../config/env.js';
import { Prisma } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { checkFileType, partLayout } from '../recording-file.js';
import { toRecordingResponse } from '../recording.mapper.js';
import type { StartRecordingUploadResponse } from '../recordings.schemas.js';
import { StartRecordingUploadCommand } from './start-recording-upload.command.js';

/**
 * Lifetime of the part URLs. A part URL only lets one write one part of this
 * upload, and a 2 GiB file on a slow link takes long, so it outlives the
 * download URLs; unfinished uploads are cleaned up after 24 hours.
 */
export const UPLOAD_URL_TTL_SECONDS = 6 * 60 * 60;

const RECORDING_EXISTS = 'The meeting already has a recording';

@CommandHandler(StartRecordingUploadCommand)
export class StartRecordingUploadHandler implements ICommandHandler<StartRecordingUploadCommand> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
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

    // The key is made by the server; the user's file name stays in the row
    const id = randomUUID();
    const storageKey = `meetings/${meetingId}/${id}`;
    const { uploadId } = await this.storage.createMultipartUpload(
      storageKey,
      type.mimeType,
    );

    const { partSize, partCount } = partLayout(size);
    const urlsExpireAt = new Date(Date.now() + UPLOAD_URL_TTL_SECONDS * 1000);
    let parts;
    let recording;
    try {
      parts = await this.storage.signUploadParts(
        storageKey,
        uploadId,
        Array.from({ length: partCount }, (_, i) => i + 1),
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
      // Leave no unfinished upload behind
      await this.storage.abortMultipartUpload(storageKey, uploadId);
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
}
