import type { MeetingRecording } from '../generated/prisma/client.js';
import type { RecordingResponse } from './recordings.schemas.js';

/** The response of a recording without URLs; GetRecordingHandler signs them. */
export function toRecordingResponse(
  recording: MeetingRecording,
): RecordingResponse {
  return {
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
}
