import { authRequest } from '../client';

/** `RecordingStatusValue` in apps/api/src/recordings/recordings.schemas.ts */
export type RecordingStatus =
  'uploading' | 'uploaded' | 'processing' | 'ready' | 'failed';

/** `RecordingResponse` in apps/api/src/recordings/recordings.schemas.ts */
export interface Recording {
  id: string;
  meetingId: string;
  uploadedById: string;
  /** Original file name */
  fileName: string;
  mimeType: string;
  /** Bytes */
  size: number;
  status: RecordingStatus;
  /** Why processing failed; null unless the status is `failed` */
  error: string | null;
  /** ISO 8601, UTC */
  createdAt: string;
  /** ISO 8601, UTC */
  updatedAt: string;
  /** Presigned URL for `<video>`/`<audio>`; null while the file is uploading */
  playbackUrl: string | null;
  /** Presigned URL that saves the file under its original name */
  downloadUrl: string | null;
  /** When both URLs stop working, ISO 8601; null without URLs */
  urlsExpireAt: string | null;
}

/**
 * The recording of a meeting the signed-in user owns or is invited to; `null`
 * when the meeting has none, `404` for someone else's meeting.
 */
export async function getRecording(
  meetingId: string,
  signal?: AbortSignal,
): Promise<Recording | null> {
  const { recording } = await authRequest<{ recording: Recording | null }>(
    `/meetings/${encodeURIComponent(meetingId)}/recording`,
    { method: 'GET', signal },
  );
  return recording;
}
