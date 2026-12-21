import type { MeetingRecording } from '../../generated/prisma/client.js';

/** What processing made of a recording: `ready`, or `failed` with a reason. */
export type ProcessingOutcome =
  { status: 'ready' } | { status: 'failed'; reason: string };

/**
 * Processes an uploaded recording. The extension point for real work such
 * as transcoding or transcription; it is also the injection token.
 * A rejection means "try again later" (the storage is down, for example);
 * a recording that cannot be processed resolves to `failed`.
 */
export abstract class RecordingProcessor {
  abstract process(recording: MeetingRecording): Promise<ProcessingOutcome>;
}
