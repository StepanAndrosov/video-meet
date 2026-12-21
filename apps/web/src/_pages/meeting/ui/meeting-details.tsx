'use client';

import { Alert, Button, Card, Skeleton, buttonVariants } from '@heroui/react';
import NextLink from 'next/link';
import type { Meeting, Recording } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/date';
import { useRequireSession, useSession } from '@/shared/lib/session';
import { focusRecordingHeading } from '../lib/focus-recording-heading';
import { useMeeting } from '../model/use-meeting';
import { useRecording, type RecordingState } from '../model/use-recording';
import {
  useRecordingUpload,
  type RecordingUpload as RecordingUploadModel,
} from '../model/use-recording-upload';
import { RecordingSection } from './recording-section';
import { RecordingUpload } from './recording-upload';

export function MeetingDetails({ id }: { id: string }) {
  // The meeting is requested only once a stored, unexpired token is found.
  const isSignedIn = useSession().status === 'authenticated';
  const { state, retry } = useMeeting(id, isSignedIn);
  // The recording is read by its own request once the meeting is known.
  const recording = useRecording(id, state.status === 'success');
  const upload = useRecordingUpload(id, {
    onUploaded: (uploaded) => {
      recording.update(uploaded);
      focusRecordingHeading();
    },
    onCancelled: () => {
      recording.update(null);
      focusRecordingHeading();
    },
  });
  const { session, mustSignIn } = useRequireSession(
    state.status === 'unauthorized' ||
      recording.state.status === 'unauthorized',
  );

  if (session.status !== 'authenticated' || mustSignIn) {
    return <MeetingSkeleton />;
  }

  switch (state.status) {
    case 'success':
      return (
        <MeetingCard
          currentUserId={session.user.sub}
          meeting={state.meeting}
          recording={recording.state}
          upload={upload}
          onRecordingDeleted={() => {
            recording.update(null);
            focusRecordingHeading();
          }}
          onRecordingReplace={(file) => {
            recording.update(null);
            upload.upload(file);
          }}
          onRecordingRetry={recording.retry}
          onRecordingProcessingRetried={(retried) => {
            recording.update(retried);
            focusRecordingHeading();
          }}
          onRecordingUrlsExpired={recording.refresh}
        />
      );
    case 'not-found':
      return <MeetingNotFound />;
    case 'error':
      return <MeetingError onRetry={retry} />;
    default:
      return <MeetingSkeleton />;
  }
}

function BackToMeetings() {
  return (
    <NextLink
      className={`${buttonVariants({ size: 'md', variant: 'tertiary' })} min-h-11`}
      href="/"
    >
      <svg
        aria-hidden="true"
        className="size-4"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        viewBox="0 0 24 24"
      >
        <path d="m15 18-6-6 6-6" />
      </svg>
      All meetings
    </NextLink>
  );
}

interface MeetingCardProps {
  meeting: Meeting;
  currentUserId: string;
  recording: RecordingState;
  upload: RecordingUploadModel;
  onRecordingRetry: () => void;
  onRecordingUrlsExpired: () => void;
  onRecordingDeleted: () => void;
  onRecordingProcessingRetried: (recording: Recording) => void;
  onRecordingReplace: (file: File) => void;
}

function MeetingCard({
  meeting,
  currentUserId,
  recording,
  upload,
  onRecordingRetry,
  onRecordingUrlsExpired,
  onRecordingDeleted,
  onRecordingProcessingRetried,
  onRecordingReplace,
}: MeetingCardProps) {
  return (
    <div className="flex w-full max-w-lg flex-col items-start gap-3">
      <BackToMeetings />
      <Card className="w-full">
        <Card.Header className="gap-1">
          <h1 className="text-2xl font-semibold wrap-break-word">
            {meeting.title}
          </h1>
          <time className="text-muted tabular-nums" dateTime={meeting.date}>
            {formatDateTime(meeting.date)}
          </time>
        </Card.Header>
        <Card.Content className="flex flex-col gap-5">
          <section
            aria-labelledby="owner-heading"
            className="flex flex-col gap-2"
          >
            <h2 id="owner-heading" className="text-sm font-medium text-muted">
              Owner
            </h2>
            <UserLine currentUserId={currentUserId} userId={meeting.ownerId} />
          </section>
          <section
            aria-labelledby="participants-heading"
            className="flex flex-col gap-2"
          >
            <h2
              id="participants-heading"
              className="text-sm font-medium text-muted"
            >
              Participants ({meeting.participants.length})
            </h2>
            {meeting.participants.length === 0 ? (
              <p className="text-sm text-muted">No one is invited yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {meeting.participants.map((userId) => (
                  <li key={userId}>
                    <UserLine currentUserId={currentUserId} userId={userId} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </Card.Content>
      </Card>
      <RecordingSection
        isOwner={meeting.ownerId === currentUserId}
        isUploading={upload.isActive}
        meetingId={meeting.id}
        state={recording}
        upload={<RecordingUpload upload={upload} />}
        onDeleted={onRecordingDeleted}
        onProcessingRetried={onRecordingProcessingRetried}
        onReplace={onRecordingReplace}
        onRetry={onRecordingRetry}
        onUrlsExpired={onRecordingUrlsExpired}
      />
    </div>
  );
}

interface UserLineProps {
  userId: string;
  currentUserId: string;
}

// The API returns user ids only (there is no user lookup yet), so others are shown by id.
function UserLine({ userId, currentUserId }: UserLineProps) {
  if (userId === currentUserId) {
    return <p className="font-medium">You</p>;
  }
  return (
    <p className="font-mono text-xs break-all text-foreground sm:text-sm">
      {userId}
    </p>
  );
}

function MeetingNotFound() {
  return (
    <Card className="w-full max-w-lg">
      <Card.Header>
        <h1 className="text-xl font-semibold">Meeting not found</h1>
        <Card.Description>
          It does not exist, or you are not its owner or participant.
        </Card.Description>
      </Card.Header>
      <Card.Footer>
        <BackToMeetings />
      </Card.Footer>
    </Card>
  );
}

function MeetingError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex w-full max-w-lg flex-col items-start gap-3">
      <BackToMeetings />
      <Alert className="w-full" role="alert" status="danger">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Title>Could not load the meeting.</Alert.Title>
          <Alert.Description>
            Check your connection and try again.
          </Alert.Description>
        </Alert.Content>
        <Button variant="danger-soft" onPress={onRetry}>
          Retry
        </Button>
      </Alert>
    </div>
  );
}

export function MeetingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading meeting"
      className="flex w-full max-w-lg flex-col items-start gap-3"
    >
      <Skeleton className="h-10 w-36 rounded-full" />
      <Card className="w-full">
        <Card.Header className="gap-2">
          <Skeleton className="h-8 w-2/3 rounded-lg" />
          <Skeleton className="h-5 w-40 rounded-lg" />
        </Card.Header>
        <Card.Content className="flex flex-col gap-5">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="h-20 w-full rounded-lg" />
        </Card.Content>
      </Card>
    </div>
  );
}
