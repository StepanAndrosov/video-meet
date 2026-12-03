import { z } from 'zod';

export const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200),
  // ISO 8601 with a time zone: 2027-01-15T10:00:00Z or 2027-01-15T13:00:00+03:00
  date: z.iso.datetime({ offset: true }),
  // Ids of the invited users
  participants: z.array(z.uuid()).max(100),
});

export type CreateMeetingDto = z.infer<typeof createMeetingSchema>;

export const meetingIdSchema = z.uuid();

export interface MeetingResponse {
  id: string;
  title: string;
  /** ISO 8601, UTC */
  date: string;
  ownerId: string;
  /** Ids of the invited users; the owner is not included */
  participants: string[];
}
