import { Chip } from '@heroui/react';
import NextLink from 'next/link';
import type { Meeting } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/date';

interface MeetingListProps {
  meetings: Meeting[];
  currentUserId: string;
}

export function MeetingList({ meetings, currentUserId }: MeetingListProps) {
  if (meetings.length === 0) {
    return (
      <p className="rounded-xl bg-surface-secondary p-4 text-sm text-muted">
        No meetings yet. Create one, or ask the organizer to invite you.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {meetings.map((meeting) => (
        <li key={meeting.id}>
          <NextLink
            className="flex min-h-11 items-center gap-3 rounded-xl border border-border p-4 transition-colors hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            href={`/meetings/${meeting.id}`}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="font-medium wrap-break-word">
                {meeting.title}
              </span>
              <time
                className="text-sm text-muted tabular-nums"
                dateTime={meeting.date}
              >
                {formatDateTime(meeting.date)}
              </time>
            </span>
            <Chip
              className="shrink-0"
              color={meeting.ownerId === currentUserId ? 'accent' : 'default'}
              size="sm"
              variant="soft"
            >
              {meeting.ownerId === currentUserId ? 'Owner' : 'Invited'}
            </Chip>
            <svg
              aria-hidden="true"
              className="size-4 shrink-0 text-muted"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              viewBox="0 0 24 24"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </NextLink>
        </li>
      ))}
    </ul>
  );
}
