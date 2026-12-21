'use client';

import { Alert, Button, Card, Chip, Skeleton } from '@heroui/react';
import type { Recording, RecordingStatus } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/date';
import { formatFileSize } from '@/shared/lib/file-size';
import type { RecordingState } from '../model/use-recording';
import { RecordingPlayer } from './recording-player';

interface RecordingSectionProps {
  state: RecordingState;
  /** The owner and the participants see different empty states. */
  isOwner: boolean;
  onRetry: () => void;
  /** The player hit expired URLs: ask for new ones. */
  onUrlsExpired: () => void;
}

export function RecordingSection({
  state,
  isOwner,
  onRetry,
  onUrlsExpired,
}: RecordingSectionProps) {
  return (
    <Card aria-labelledby="recording-heading" className="w-full" role="region">
      <Card.Header>
        <h2 id="recording-heading" className="text-lg font-semibold">
          Recording
        </h2>
      </Card.Header>
      <Card.Content>
        <RecordingContent
          isOwner={isOwner}
          state={state}
          onRetry={onRetry}
          onUrlsExpired={onUrlsExpired}
        />
      </Card.Content>
    </Card>
  );
}

function RecordingContent({
  state,
  isOwner,
  onRetry,
  onUrlsExpired,
}: RecordingSectionProps) {
  switch (state.status) {
    case 'success':
      return state.recording ? (
        <RecordingDetails
          recording={state.recording}
          onUrlsExpired={onUrlsExpired}
        />
      ) : (
        <p className="text-sm text-muted">
          {isOwner
            ? 'You have not uploaded a recording of this meeting yet.'
            : 'The recording has not been uploaded yet.'}
        </p>
      );
    case 'error':
      return (
        <Alert className="w-full" role="alert" status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Could not load the recording.</Alert.Title>
            <Alert.Description>
              Check your connection and try again.
            </Alert.Description>
          </Alert.Content>
          <Button variant="danger-soft" onPress={onRetry}>
            Retry
          </Button>
        </Alert>
      );
    default:
      return <RecordingSkeleton />;
  }
}

interface RecordingDetailsProps {
  recording: Recording;
  onUrlsExpired: () => void;
}

function RecordingDetails({ recording, onUrlsExpired }: RecordingDetailsProps) {
  const canPlay =
    recording.status !== 'uploading' &&
    recording.status !== 'failed' &&
    recording.playbackUrl !== null &&
    recording.downloadUrl !== null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="font-medium break-all">{recording.fileName}</p>
          <p className="text-sm text-muted tabular-nums">
            {formatFileSize(recording.size)} · Uploaded{' '}
            <time dateTime={recording.createdAt}>
              {formatDateTime(recording.createdAt)}
            </time>
          </p>
        </div>
        {/* Polite live region: status changes from polling are announced. */}
        <div aria-atomic="true" aria-live="polite" role="status">
          <span className="sr-only">Status: </span>
          <StatusChip status={recording.status} />
        </div>
      </div>
      <StatusNote recording={recording} />
      {canPlay && (
        <RecordingPlayer
          key={recording.id}
          recording={recording}
          onUrlsExpired={onUrlsExpired}
        />
      )}
    </div>
  );
}

const statusLabels: Record<RecordingStatus, string> = {
  uploading: 'Uploading',
  uploaded: 'Processing',
  processing: 'Processing',
  ready: 'Ready',
  failed: 'Processing failed',
};

const statusColors = {
  uploading: 'default',
  uploaded: 'accent',
  processing: 'accent',
  ready: 'success',
  failed: 'danger',
} as const satisfies Record<RecordingStatus, string>;

function StatusChip({ status }: { status: RecordingStatus }) {
  return (
    <Chip color={statusColors[status]} variant="soft">
      {statusLabels[status]}
    </Chip>
  );
}

function StatusNote({ recording }: { recording: Recording }) {
  switch (recording.status) {
    case 'uploading':
      return (
        <p className="text-sm text-muted">
          The file is still being uploaded. It can be played once the upload
          finishes.
        </p>
      );
    case 'uploaded':
    case 'processing':
      return (
        <p className="text-sm text-muted">
          The recording is being processed. You can already play it; this page
          updates by itself.
        </p>
      );
    case 'failed':
      return (
        <Alert className="w-full" status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>The recording could not be processed.</Alert.Title>
            <Alert.Description>
              {recording.error ?? 'The reason is unknown.'}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      );
    default:
      return null;
  }
}

function RecordingSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading recording"
      className="flex flex-col gap-3"
    >
      <Skeleton className="h-5 w-2/3 rounded-lg" />
      <Skeleton className="h-4 w-1/2 rounded-lg" />
      <Skeleton className="aspect-video w-full rounded-lg" />
    </div>
  );
}
