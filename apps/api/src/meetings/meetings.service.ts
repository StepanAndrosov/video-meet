import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateMeetingDto, MeetingResponse } from './meetings.schemas.js';

const withParticipants = {
  participants: { select: { userId: true } },
} satisfies Prisma.MeetingInclude;

type MeetingWithParticipants = Prisma.MeetingGetPayload<{
  include: typeof withParticipants;
}>;

@Injectable()
export class MeetingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    ownerId: string,
    { title, date, participants }: CreateMeetingDto,
  ): Promise<MeetingResponse> {
    // The owner is in the meeting anyway, and a repeated id adds nothing.
    const participantIds = [...new Set(participants)].filter(
      (id) => id !== ownerId,
    );
    await this.assertUsersExist(participantIds);

    const meeting = await this.prisma.meeting.create({
      data: {
        title,
        date: new Date(date),
        ownerId,
        participants: {
          create: participantIds.map((userId) => ({ userId })),
        },
      },
      include: withParticipants,
    });
    return toResponse(meeting);
  }

  /** Meetings the user owns or is invited to, earliest first. */
  async findAllForUser(userId: string): Promise<MeetingResponse[]> {
    const meetings = await this.prisma.meeting.findMany({
      where: visibleTo(userId),
      include: withParticipants,
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    return meetings.map(toResponse);
  }

  /** Throws `NotFoundException` also when the user may not see the meeting. */
  async findOneForUser(id: string, userId: string): Promise<MeetingResponse> {
    const meeting = await this.prisma.meeting.findFirst({
      where: { id, ...visibleTo(userId) },
      include: withParticipants,
    });
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }
    return toResponse(meeting);
  }

  private async assertUsersExist(ids: string[]): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const found = await this.prisma.user.count({ where: { id: { in: ids } } });
    if (found !== ids.length) {
      throw new BadRequestException('Some participants do not exist');
    }
  }
}

function visibleTo(userId: string): Prisma.MeetingWhereInput {
  return {
    OR: [{ ownerId: userId }, { participants: { some: { userId } } }],
  };
}

function toResponse(meeting: MeetingWithParticipants): MeetingResponse {
  return {
    id: meeting.id,
    title: meeting.title,
    date: meeting.date.toISOString(),
    ownerId: meeting.ownerId,
    participants: meeting.participants.map((p) => p.userId),
  };
}
