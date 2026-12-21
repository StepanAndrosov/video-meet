'use client';

import { Alert, Button, Label, ProgressBar, Spinner } from '@heroui/react';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { RECORDING_MAX_SIZE_BYTES } from '@/shared/config';
import { focusRecordingHeading } from '../lib/focus-recording-heading';
import { formatFileSize } from '@/shared/lib/file-size';
import {
  ACCEPT_ATTRIBUTE,
  ACCEPTED_EXTENSIONS,
  formatLimit,
} from '../model/recording-file';
import type { RecordingUpload as RecordingUploadModel } from '../model/use-recording-upload';

interface RecordingUploadProps {
  /** `useRecordingUpload` of the page: the block shows its state. */
  upload: RecordingUploadModel;
}

/**
 * The owner's upload area: a drop zone with "Choose file" while nothing is
 * uploaded, then the progress with "Cancel", or "Retry"/"Cancel" after an
 * interruption.
 */
export function RecordingUpload({ upload }: RecordingUploadProps) {
  const { state } = upload;
  // Each step replaces the buttons of the one before, focus included
  const shownStatus = useRef(state.status);
  useEffect(() => {
    if (shownStatus.current === state.status) return;
    shownStatus.current = state.status;
    focusRecordingHeading();
  }, [state.status]);
  switch (state.status) {
    case 'idle':
      return <DropZone error={state.error} onFile={upload.upload} />;
    case 'interrupted':
      return (
        <Alert className="w-full" role="alert" status="danger">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>The upload was interrupted.</Alert.Title>
            <Alert.Description>
              <span className="break-all">{state.fileName}</span> was not
              uploaded.{' '}
              {state.error ??
                'Check your connection, then upload the file again.'}
            </Alert.Description>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                className="min-h-11"
                variant="danger"
                onPress={upload.retry}
              >
                Retry
              </Button>
              <Button
                className="min-h-11"
                variant="tertiary"
                onPress={upload.cancel}
              >
                Cancel
              </Button>
            </div>
          </Alert.Content>
        </Alert>
      );
    default:
      return <UploadProgress state={state} onCancel={upload.cancel} />;
  }
}

interface DropZoneProps {
  error: string | null;
  onFile: (file: File) => void;
}

function DropZone({ error, onFile }: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const hintId = useId();
  const errorId = useId();
  const formats = ACCEPTED_EXTENSIONS.map((e) => e.toUpperCase()).join(', ');

  const hasFiles = (event: DragEvent) =>
    event.dataTransfer.types.includes('Files');

  return (
    <div className="flex flex-col gap-2">
      <div
        className={`flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
          isDragging
            ? 'border-accent bg-accent-soft'
            : error
              ? 'border-danger'
              : 'border-border'
        }`}
        onDragEnter={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          // Leaving for a child of the zone is not leaving the zone
          if (event.currentTarget.contains(event.relatedTarget as Node)) return;
          setIsDragging(false);
        }}
        onDragOver={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) onFile(file);
        }}
      >
        <svg
          aria-hidden="true"
          className="size-8 text-muted"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          viewBox="0 0 24 24"
        >
          <path d="M12 16V4m0 0-4 4m4-4 4 4" />
          <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        <p className="font-medium">
          <span className="hidden sm:inline">
            Drag the recording here or choose it on your device
          </span>
          <span className="sm:hidden">Choose the recording on your device</span>
        </p>
        <p className="text-sm text-muted" id={hintId}>
          {formats} · up to {formatLimit(RECORDING_MAX_SIZE_BYTES)}
        </p>
        <Button
          aria-describedby={error ? `${hintId} ${errorId}` : hintId}
          className="min-h-11"
          variant="primary"
          onPress={() => input.current?.click()}
        >
          Choose file
        </Button>
        <input
          ref={input}
          accept={ACCEPT_ATTRIBUTE}
          aria-hidden="true"
          className="hidden"
          tabIndex={-1}
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            // The same file can be chosen again after an error
            event.target.value = '';
            if (file) onFile(file);
          }}
        />
      </div>
      {error && (
        <p className="text-sm text-danger" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

type ProgressState = Exclude<
  RecordingUploadModel['state'],
  { status: 'idle' } | { status: 'interrupted' }
>;

function UploadProgress({
  state,
  onCancel,
}: {
  state: ProgressState;
  onCancel: () => void;
}) {
  const loaded =
    state.status === 'uploading'
      ? state.loaded
      : state.status === 'completing'
        ? state.total
        : 0;
  const total = state.status === 'cancelling' ? 0 : state.total;
  const percent = total > 0 ? Math.min(100, (loaded / total) * 100) : 0;
  // Screen readers hear every tenth, not every progress event
  const announced = Math.floor(percent / 10) * 10;
  const label =
    state.status === 'completing'
      ? 'Finishing the upload…'
      : state.status === 'cancelling'
        ? 'Cancelling…'
        : 'Uploading';

  return (
    <div className="flex flex-col gap-3">
      <p className="font-medium break-all">{state.fileName}</p>
      <ProgressBar
        className="w-full"
        isIndeterminate={state.status !== 'uploading'}
        value={percent}
      >
        <Label>{label}</Label>
        {state.status === 'uploading' && <ProgressBar.Output />}
        <ProgressBar.Track>
          <ProgressBar.Fill />
        </ProgressBar.Track>
      </ProgressBar>
      {state.status === 'uploading' && (
        <p className="text-sm text-muted tabular-nums">
          {formatFileSize(loaded)} of {formatFileSize(total)}
        </p>
      )}
      <p aria-atomic="true" aria-live="polite" className="sr-only">
        {state.status === 'uploading' ? `Uploaded ${announced}%` : label}
      </p>
      <div>
        <Button
          className="min-h-11"
          isPending={state.status === 'cancelling'}
          variant="tertiary"
          onPress={onCancel}
        >
          {({ isPending }) => (
            <>
              {isPending && <Spinner color="current" size="sm" />}
              Cancel upload
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
