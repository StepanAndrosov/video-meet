import { authRequest } from '../client';

/** `MeetingResponse` in apps/api/src/meetings/meetings.schemas.ts */
export interface Meeting {
  id: string;
  title: string;
  /** ISO 8601, UTC */
  date: string;
  ownerId: string;
  /** Ids of the invited users; the owner is not included */
  participants: string[];
}

/** Meetings the signed-in user owns or is invited to, earliest first. */
export function getMeetings(signal?: AbortSignal): Promise<Meeting[]> {
  return authRequest('/meetings', { method: 'GET', signal });
}
