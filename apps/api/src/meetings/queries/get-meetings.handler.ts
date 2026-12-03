import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  toMeetingResponse,
  visibleTo,
  withParticipants,
} from '../meeting.mapper.js';
import type { MeetingResponse } from '../meetings.schemas.js';
import { GetMeetingsQuery } from './get-meetings.query.js';

@QueryHandler(GetMeetingsQuery)
export class GetMeetingsHandler implements IQueryHandler<GetMeetingsQuery> {
  constructor(private readonly prisma: PrismaService) {}

  async execute({ userId }: GetMeetingsQuery): Promise<MeetingResponse[]> {
    const meetings = await this.prisma.meeting.findMany({
      where: visibleTo(userId),
      include: withParticipants,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    return meetings.map(toMeetingResponse);
  }
}
