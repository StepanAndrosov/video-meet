import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import type { JwtPayload } from '../auth/auth.schemas.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import {
  type CreateMeetingDto,
  createMeetingSchema,
  meetingIdSchema,
  type MeetingResponse,
} from './meetings.schemas.js';
import { MeetingsService } from './meetings.service.js';

@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Post()
  create(
    @CurrentUser() user: JwtPayload,
    @Body({ schema: createMeetingSchema }) body: CreateMeetingDto,
  ): Promise<MeetingResponse> {
    return this.meetingsService.create(user.sub, body);
  }

  @Get()
  findAll(@CurrentUser() user: JwtPayload): Promise<MeetingResponse[]> {
    return this.meetingsService.findAllForUser(user.sub);
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', { schema: meetingIdSchema }) id: string,
  ): Promise<MeetingResponse> {
    return this.meetingsService.findOneForUser(id, user.sub);
  }
}
