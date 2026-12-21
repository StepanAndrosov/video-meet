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

/** `UploadPartResponse` in apps/api/src/recordings/recordings.schemas.ts */
export interface UploadPart {
  partNumber: number;
  /** Presigned URL: `PUT` the bytes of the part, keep the `ETag` header */
  url: string;
}

/** `StartRecordingUploadResponse` in apps/api/src/recordings/recordings.schemas.ts */
export interface StartedRecordingUpload {
  /** The new recording, status `uploading` */
  recording: Recording;
  upload: {
    /** Bytes in each part; the last part holds the rest of the file */
    partSize: number;
    parts: UploadPart[];
    /** When the part URLs stop working, ISO 8601 */
    urlsExpireAt: string;
  };
}

/** A part stored by the storage, with the `ETag` its `PUT` answered with. */
export interface UploadedPart {
  partNumber: number;
  etag: string;
}

/**
 * Starts a multipart upload of the meeting's recording (owner only): `400`
 * for a wrong type or size, `409` when the meeting already has a recording,
 * `429` over the hourly limit of started uploads.
 */
export function startRecordingUpload(
  meetingId: string,
  file: { fileName: string; mimeType: string; size: number },
  signal?: AbortSignal,
): Promise<StartedRecordingUpload> {
  return authRequest<StartedRecordingUpload>(
    `/meetings/${encodeURIComponent(meetingId)}/recording`,
    { method: 'POST', body: JSON.stringify(file), signal },
  );
}

/** Joins the uploaded parts; the recording becomes `uploaded`. */
export async function completeRecordingUpload(
  meetingId: string,
  parts: UploadedPart[],
  signal?: AbortSignal,
): Promise<Recording> {
  const { recording } = await authRequest<{ recording: Recording }>(
    `/meetings/${encodeURIComponent(meetingId)}/recording/complete`,
    { method: 'POST', body: JSON.stringify({ parts }), signal },
  );
  return recording;
}

/** Cancels an upload in progress or deletes the recording and its file. */
export async function deleteRecording(meetingId: string): Promise<void> {
  await authRequest<null>(
    `/meetings/${encodeURIComponent(meetingId)}/recording`,
    { method: 'DELETE' },
  );
}

/**
 * Queues a recording whose processing failed again (owner only); it becomes
 * `uploaded`. `409` when the recording is not `failed`.
 */
export async function retryRecordingProcessing(
  meetingId: string,
): Promise<Recording> {
  const { recording } = await authRequest<{ recording: Recording }>(
    `/meetings/${encodeURIComponent(meetingId)}/recording/retry`,
    { method: 'POST' },
  );
  return recording;
}
