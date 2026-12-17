import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { CompleteRecordingUploadHandler } from './commands/complete-recording-upload.handler.js';
import { DeleteRecordingHandler } from './commands/delete-recording.handler.js';
import { StartRecordingUploadHandler } from './commands/start-recording-upload.handler.js';
import { GetRecordingHandler } from './queries/get-recording.handler.js';
import { RecordingsController } from './recordings.controller.js';
import {
  UPLOAD_START_LIMIT,
  UPLOAD_START_TTL_MS,
} from './user-throttler.guard.js';

@Module({
  imports: [
    AuthModule,
    StorageModule,
    // Applied by UserThrottlerGuard to the start of an upload only
    ThrottlerModule.forRoot([
      { limit: UPLOAD_START_LIMIT, ttl: UPLOAD_START_TTL_MS },
    ]),
  ],
  controllers: [RecordingsController],
  providers: [
    GetRecordingHandler,
    StartRecordingUploadHandler,
    CompleteRecordingUploadHandler,
    DeleteRecordingHandler,
  ],
})
export class RecordingsModule {}
