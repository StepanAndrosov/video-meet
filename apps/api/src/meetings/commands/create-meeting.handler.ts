import { BadRequestException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UsersExistQuery } from '../../users/queries/users-exist.query.js';
import { toMeetingResponse, withParticipants } from '../meeting.mapper.js';
import type { MeetingResponse } from '../meetings.schemas.js';
import { CreateMeetingCommand } from './create-meeting.command.js';

@CommandHandler(CreateMeetingCommand)
export class CreateMeetingHandler implements ICommandHandler<CreateMeetingCommand> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
  ) {}

  async execute({
    ownerId,
    title,
    date,
    participants,
  }: CreateMeetingCommand): Promise<MeetingResponse> {
    // The owner is in the meeting anyway, and a repeated id adds nothing.
    const participantIds = [...new Set(participants)].filter(
      (id) => id !== ownerId,
    );
    const exist = await this.queryBus.execute(
      new UsersExistQuery(participantIds),
    );
    if (!exist) {
      throw new BadRequestException('Some participants do not exist');
    }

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
    return toMeetingResponse(meeting);
  }
}
