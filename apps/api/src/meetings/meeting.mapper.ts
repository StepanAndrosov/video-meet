import type { Prisma } from '../generated/prisma/client.js';
import type { MeetingResponse } from './meetings.schemas.js';

/** Loads what `toMeetingResponse` needs; pass it as `include`. */
export const withParticipants = {
  participants: { select: { userId: true } },
} satisfies Prisma.MeetingInclude;

type MeetingWithParticipants = Prisma.MeetingGetPayload<{
  include: typeof withParticipants;
}>;

/** Meetings the user owns or is invited to. */
export function visibleTo(userId: string): Prisma.MeetingWhereInput {
  return {
    OR: [{ ownerId: userId }, { participants: { some: { userId } } }],
  };
}

export function toMeetingResponse(
  meeting: MeetingWithParticipants,
): MeetingResponse {
  return {
    id: meeting.id,
    title: meeting.title,
    date: meeting.date.toISOString(),
    ownerId: meeting.ownerId,
    participants: meeting.participants.map((p) => p.userId),
  };
}
