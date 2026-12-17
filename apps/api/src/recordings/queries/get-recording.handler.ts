import { ConfigService } from '@nestjs/config';
import { type IQueryHandler, QueryBus, QueryHandler } from '@nestjs/cqrs';
import type { Env } from '../../config/env.js';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import type {
  GetRecordingResponse,
  RecordingResponse,
} from '../recordings.schemas.js';
import { GetRecordingQuery } from './get-recording.query.js';

@QueryHandler(GetRecordingQuery)
export class GetRecordingHandler implements IQueryHandler<GetRecordingQuery> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute({
    meetingId,
    userId,
  }: GetRecordingQuery): Promise<GetRecordingResponse> {
    // Owner or participant; anyone else gets the 404 of GetMeetingQuery
    await this.queryBus.execute(new GetMeetingQuery(meetingId, userId));

    const recording = await this.prisma.meetingRecording.findUnique({
      where: { meetingId },
    });
    if (!recording) {
      return { recording: null };
    }
    return { recording: await this.toResponse(recording) };
  }

  private async toResponse(
    recording: MeetingRecording,
  ): Promise<RecordingResponse> {
    const response: RecordingResponse = {
      id: recording.id,
      meetingId: recording.meetingId,
      uploadedById: recording.uploadedById,
      fileName: recording.fileName,
      mimeType: recording.mimeType,
      size: Number(recording.size),
      status: recording.status,
      error: recording.error,
      createdAt: recording.createdAt.toISOString(),
      updatedAt: recording.updatedAt.toISOString(),
      playbackUrl: null,
      downloadUrl: null,
      urlsExpireAt: null,
    };
    // Until the upload completes there is no object to link to
    if (recording.status === 'uploading') {
      return response;
    }

    const ttl = this.config.get('RECORDING_URL_TTL_SECONDS', { infer: true });
    const expireAt = new Date(Date.now() + ttl * 1000);
    const sign = (disposition: 'inline' | 'attachment') =>
      this.storage.signDownload(recording.storageKey, {
        fileName: recording.fileName,
        contentType: recording.mimeType,
        disposition,
        ttl,
      });
    const [playbackUrl, downloadUrl] = await Promise.all([
      sign('inline'),
      sign('attachment'),
    ]);
    return {
      ...response,
      playbackUrl,
      downloadUrl,
      urlsExpireAt: expireAt.toISOString(),
    };
  }
}
