import { z } from 'zod';

export const recordingMeetingIdSchema = z.uuid();

export type RecordingStatusValue =
  'uploading' | 'uploaded' | 'processing' | 'ready' | 'failed';

export interface RecordingResponse {
  id: string;
  meetingId: string;
  uploadedById: string;
  /** Original file name */
  fileName: string;
  mimeType: string;
  /** Bytes */
  size: number;
  status: RecordingStatusValue;
  /** Why processing failed; null unless the status is `failed` */
  error: string | null;
  /** ISO 8601, UTC */
  createdAt: string;
  /** ISO 8601, UTC */
  updatedAt: string;
  /**
   * Presigned URLs of the file: `playbackUrl` for `<video>`/`<audio>`,
   * `downloadUrl` saves it under the original name. Null while the file is
   * still being uploaded.
   */
  playbackUrl: string | null;
  downloadUrl: string | null;
  /** When both URLs stop working, ISO 8601; null without URLs */
  urlsExpireAt: string | null;
}

/** `recording` is null when the meeting has no recording. */
export interface GetRecordingResponse {
  recording: RecordingResponse | null;
}
