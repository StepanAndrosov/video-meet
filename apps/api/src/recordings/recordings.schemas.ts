import { z } from 'zod';

export const recordingMeetingIdSchema = z.uuid();

export const startRecordingUploadSchema = z.object({
  // Original file name: shown to users, never part of the object key
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    // eslint-disable-next-line no-control-regex
    .regex(/^[^\u0000-\u001f\u007f/\\]+$/, 'No control characters or slashes'),
  mimeType: z.string().trim().min(1).max(255),
  // Bytes; the limit RECORDING_MAX_SIZE_BYTES is checked by the handler
  size: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

export type StartRecordingUploadDto = z.infer<
  typeof startRecordingUploadSchema
>;

export const completeRecordingUploadSchema = z.object({
  // Every part of the upload with the ETag the storage answered its PUT with
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(10_000),
        etag: z.string().trim().min(1).max(200),
      }),
    )
    .min(1)
    .max(10_000),
});

export type CompleteRecordingUploadDto = z.infer<
  typeof completeRecordingUploadSchema
>;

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

export interface UploadPartResponse {
  partNumber: number;
  /** Presigned URL: `PUT` the bytes of the part, keep the `ETag` header */
  url: string;
}

export interface StartRecordingUploadResponse {
  /** The new recording, status `uploading` */
  recording: RecordingResponse;
  upload: {
    /** Bytes in each part; the last part holds the rest of the file */
    partSize: number;
    parts: UploadPartResponse[];
    /** When the part URLs stop working, ISO 8601 */
    urlsExpireAt: string;
  };
}
