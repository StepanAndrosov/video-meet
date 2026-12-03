import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  toMeetingResponse,
  visibleTo,
  withParticipants,
} from '../meeting.mapper.js';
import type { MeetingResponse } from '../meetings.schemas.js';
import { GetMeetingQuery } from './get-meeting.query.js';

@QueryHandler(GetMeetingQuery)
export class GetMeetingHandler implements IQueryHandler<GetMeetingQuery> {
  constructor(private readonly prisma: PrismaService) {}

  async execute({ id, userId }: GetMeetingQuery): Promise<MeetingResponse> {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id, ...visibleTo(userId) },
      include: withParticipants,
    });
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }
    return toMeetingResponse(meeting);
  }
}
