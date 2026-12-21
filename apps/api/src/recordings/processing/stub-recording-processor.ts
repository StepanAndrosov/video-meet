import { Injectable } from '@nestjs/common';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { StorageService } from '../../storage/storage.service.js';
import {
  type ProcessingOutcome,
  RecordingProcessor,
} from './recording-processor.js';

/** Stand-in for real processing: the file must be in the bucket with its size. */
@Injectable()
export class StubRecordingProcessor extends RecordingProcessor {
  constructor(private readonly storage: StorageService) {
    super();
  }

  async process({
    storageKey,
    size,
  }: MeetingRecording): Promise<ProcessingOutcome> {
    const stored = await this.storage.headObject(storageKey);
    if (!stored) {
      return { status: 'failed', reason: 'The file is missing from storage' };
    }
    if (stored.size !== Number(size)) {
      return {
        status: 'failed',
        reason: `The file has ${stored.size} bytes instead of ${size}`,
      };
    }
    return { status: 'ready' };
  }
}
