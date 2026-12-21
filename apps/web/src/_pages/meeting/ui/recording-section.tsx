'use client';

import { Alert, Button, Card, Chip, Skeleton } from '@heroui/react';
import type { ReactNode } from 'react';
import type { Recording, RecordingStatus } from '@/shared/api';
import { formatDateTime } from '@/shared/lib/date';
import { formatFileSize } from '@/shared/lib/file-size';
import type { RecordingState } from '../model/use-recording';
import { DeleteRecordingButton } from './delete-recording-button';
import { RecordingPlayer } from './recording-player';
import { ReplaceRecordingButton } from './replace-recording-button';
import { RetryProcessingButton } from './retry-processing-button';

interface RecordingSectionProps {
  meetingId: string;
  state: RecordingState;
  /** The owner and the participants see different empty states. */
  isOwner: boolean;
  /**
   * The owner's upload area (`RecordingUpload`), shown instead of
   * the empty state and, while `isUploading`, instead of the recording.
   */
  upload: ReactNode;
  isUploading: boolean;
  onRetry: () => void;
  /** The player hit expired URLs: ask for new ones. */
  onUrlsExpired: () => void;
  onDeleted: () => void;
  /** Processing was queued again: show the returned recording. */
  onProcessingRetried: (recording: Recording) => void;
  /** The old recording is deleted: upload `file` in its place. */
  onReplace: (file: File) => void;
}

export function RecordingSection(props: RecordingSectionProps) {
  return (
    <Card aria-labelledby="recording-heading" className="w-full" role="region">
      <Card.Header>
        {/* Focus lands here when the button that had it goes away */}
        <h2
          id="recording-heading"
          className="text-lg font-semibold outline-none"
          tabIndex={-1}
        >
          Recording
        </h2>
      </Card.Header>
      <Card.Content>
        <RecordingContent {...props} />
      </Card.Content>
    </Card>
  );
}

function RecordingContent({
  meetingId,
  state,
  isOwner,
  upload,
  isUploading,
  onRetry,
  onUrlsExpired,
  onDeleted,
  onProcessingRetried,
  onReplace,
}: RecordingSectionProps) {
  if (isOwner && isUploading) return upload;
  switch (state.status) {
    case 'success':
      if (state.recording) {
        return (
          <RecordingDetails
            isOwner={isOwner}
            recording={state.recording}
            onUrlsExpired={onUrlsExpired}
            actions={
              isOwner && (
                <>
                  {state.recording.status === 'failed' && (
                    <RetryProcessingButton
                      meetingId={meetingId}
                      // Asks again in the background, as for expired URLs
                      onOutdated={onUrlsExpired}
                      onRetried={onProcessingRetried}
                    />
                  )}
                  <ReplaceRecordingButton
                    fileName={state.recording.fileName}
                    meetingId={meetingId}
                    // Not uploading in this tab (that shows the upload area):
                    // left unfinished here or elsewhere (FR-19)
                    mode={
                      state.recording.status === 'uploading'
                        ? 'restart'
                        : 'replace'
                    }
                    onReplace={onReplace}
                  />
                  <DeleteRecordingButton
                    fileName={state.recording.fileName}
                    meetingId={meetingId}
                    onDeleted={onDeleted}
                  />
                </>
              )
            }
          />
        );
      }
      return isOwner ? (
        upload
      ) : (
        <p className="text-sm text-muted">
          The recording has not been uploaded yet.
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
  isOwner: boolean;
  onUrlsExpired: () => void;
  /** The owner's buttons under the recording. */
  actions: ReactNode;
}

function RecordingDetails({
  recording,
  isOwner,
  onUrlsExpired,
  actions,
}: RecordingDetailsProps) {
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
      <StatusNote isOwner={isOwner} recording={recording} />
      {canPlay && (
        <RecordingPlayer
          key={recording.id}
          recording={recording}
          onUrlsExpired={onUrlsExpired}
        />
      )}
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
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

function StatusNote({
  recording,
  isOwner,
}: {
  recording: Recording;
  isOwner: boolean;
}) {
  switch (recording.status) {
    case 'uploading':
      // The owner's own upload in this tab shows the upload area instead
      if (isOwner) {
        return (
          <Alert className="w-full" status="warning">
            <Alert.Indicator />
            <Alert.Content>
              <Alert.Title>The upload was not finished.</Alert.Title>
              <Alert.Description>
                It may still be running in another tab or on another device.
                Otherwise, start over with the file. Unfinished uploads are
                removed automatically.
              </Alert.Description>
            </Alert.Content>
          </Alert>
        );
      }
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
