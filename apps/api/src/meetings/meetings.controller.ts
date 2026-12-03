import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { JwtPayload } from '../auth/auth.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateMeetingCommand } from './commands/create-meeting.command.js';
import {
  type CreateMeetingDto,
  createMeetingSchema,
  meetingIdSchema,
  type MeetingResponse,
} from './meetings.schemas.js';
import { GetMeetingQuery } from './queries/get-meeting.query.js';
import { GetMeetingsQuery } from './queries/get-meetings.query.js';

@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  @Post()
  create(
    @CurrentUser() user: JwtPayload,
    @Body({ schema: createMeetingSchema })
    { title, date, participants }: CreateMeetingDto,
  ): Promise<MeetingResponse> {
    return this.commandBus.execute(
      new CreateMeetingCommand(user.sub, title, date, participants),
    );
  }

  @Get()
  findAll(@CurrentUser() user: JwtPayload): Promise<MeetingResponse[]> {
    return this.queryBus.execute(new GetMeetingsQuery(user.sub));
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: meetingIdSchema }) id: string,
  ): Promise<MeetingResponse> {
    return this.queryBus.execute(new GetMeetingQuery(id, user.sub));
  }
}
