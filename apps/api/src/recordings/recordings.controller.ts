import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { JwtPayload } from '../auth/auth.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CompleteRecordingUploadCommand } from './commands/complete-recording-upload.command.js';
import { DeleteRecordingCommand } from './commands/delete-recording.command.js';
import { RetryRecordingProcessingCommand } from './commands/retry-recording-processing.command.js';
import { StartRecordingUploadCommand } from './commands/start-recording-upload.command.js';
import { GetRecordingQuery } from './queries/get-recording.query.js';
import {
  type CompleteRecordingUploadDto,
  completeRecordingUploadSchema,
  type GetRecordingResponse,
  recordingMeetingIdSchema,
  type StartRecordingUploadDto,
  type StartRecordingUploadResponse,
  startRecordingUploadSchema,
} from './recordings.schemas.js';

@Controller('meetings/:id/recording')
@UseGuards(JwtAuthGuard)
export class RecordingsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Get()
  find(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
  ): Promise<GetRecordingResponse> {
    return this.queryBus.execute(new GetRecordingQuery(meetingId, user.sub));
  }

  @Post()
  startUpload(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
    @Body({ schema: startRecordingUploadSchema })
    { fileName, mimeType, size }: StartRecordingUploadDto,
  ): Promise<StartRecordingUploadResponse> {
    return this.commandBus.execute(
      new StartRecordingUploadCommand(
        meetingId,
        user.sub,
        fileName,
        mimeType,
        size,
      ),
    );
  }

  @Post('complete')
  @HttpCode(HttpStatus.OK)
  completeUpload(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
    @Body({ schema: completeRecordingUploadSchema })
    { parts }: CompleteRecordingUploadDto,
  ): Promise<GetRecordingResponse> {
    return this.commandBus.execute(
      new CompleteRecordingUploadCommand(meetingId, user.sub, parts),
    );
  }

  /** Queues a recording whose processing failed again. */
  @Post('retry')
  @HttpCode(HttpStatus.OK)
  retryProcessing(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
  ): Promise<GetRecordingResponse> {
    return this.commandBus.execute(
      new RetryRecordingProcessingCommand(meetingId, user.sub),
    );
  }

  /** Cancels an upload in progress or deletes the recording and its file. */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
  ): Promise<void> {
    return this.commandBus.execute(
      new DeleteRecordingCommand(meetingId, user.sub),
    );
  }
}
