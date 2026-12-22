import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { CleanUpStaleUploadsHandler } from './commands/clean-up-stale-uploads.handler.js';
import { CompleteRecordingUploadHandler } from './commands/complete-recording-upload.handler.js';
import { DeleteRecordingHandler } from './commands/delete-recording.handler.js';
import { ProcessRecordingHandler } from './commands/process-recording.handler.js';
import { RecoverRecordingProcessingHandler } from './commands/recover-recording-processing.handler.js';
import { RetryRecordingProcessingHandler } from './commands/retry-recording-processing.handler.js';
import { StartRecordingUploadHandler } from './commands/start-recording-upload.handler.js';
import { BullRecordingProcessingQueue } from './processing/bull-recording-processing-queue.js';
import { RECORDING_PROCESSING_QUEUE } from './processing/recording-processing.constants.js';
import { RecordingProcessingConsumer } from './processing/recording-processing.consumer.js';
import { RecordingProcessingQueue } from './processing/recording-processing-queue.js';
import { RecordingProcessingRecovery } from './processing/recording-processing-recovery.js';
import { RecordingProcessor } from './processing/recording-processor.js';
import { RECORDING_CLEANUP_QUEUE } from './processing/stale-upload-cleanup.constants.js';
import { StaleUploadCleanupConsumer } from './processing/stale-upload-cleanup.consumer.js';
import { StaleUploadCleanupScheduler } from './processing/stale-upload-cleanup.scheduler.js';
import { StubRecordingProcessor } from './processing/stub-recording-processor.js';
import { GetRecordingHandler } from './queries/get-recording.handler.js';
import { RecordingsController } from './recordings.controller.js';

@Module({
  imports: [
    AuthModule,
    StorageModule,
    // Only for its ThrottlerStorage: StartRecordingUploadHandler counts the
    // starts itself, after its checks, so failed requests do not count
    ThrottlerModule.forRoot({ throttlers: [] }),
    // Redis connection: BullModule.forRootAsync in AppModule
    BullModule.registerQueue(
      { name: RECORDING_PROCESSING_QUEUE },
      { name: RECORDING_CLEANUP_QUEUE },
    ),
  ],
  controllers: [RecordingsController],
  providers: [
    GetRecordingHandler,
    StartRecordingUploadHandler,
    CompleteRecordingUploadHandler,
    DeleteRecordingHandler,
    ProcessRecordingHandler,
    RecoverRecordingProcessingHandler,
    RetryRecordingProcessingHandler,
    CleanUpStaleUploadsHandler,
    // Handlers inject the abstract classes, never BullMQ or the stub
    {
      provide: RecordingProcessingQueue,
      useClass: BullRecordingProcessingQueue,
    },
    { provide: RecordingProcessor, useClass: StubRecordingProcessor },
    RecordingProcessingConsumer,
    RecordingProcessingRecovery,
    StaleUploadCleanupConsumer,
    StaleUploadCleanupScheduler,
  ],
})
export class RecordingsModule {}
