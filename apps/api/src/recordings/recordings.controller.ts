import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import type { JwtPayload } from '../auth/auth.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { GetRecordingQuery } from './queries/get-recording.query.js';
import {
  type GetRecordingResponse,
  recordingMeetingIdSchema,
} from './recordings.schemas.js';

@Controller('meetings/:id/recording')
@UseGuards(JwtAuthGuard)
export class RecordingsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get()
  find(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: recordingMeetingIdSchema }) meetingId: string,
  ): Promise<GetRecordingResponse> {
    return this.queryBus.execute(new GetRecordingQuery(meetingId, user.sub));
  }
}
