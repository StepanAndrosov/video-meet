import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { GetRecordingHandler } from './queries/get-recording.handler.js';
import { RecordingsController } from './recordings.controller.js';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [RecordingsController],
  providers: [GetRecordingHandler],
})
export class RecordingsModule {}
