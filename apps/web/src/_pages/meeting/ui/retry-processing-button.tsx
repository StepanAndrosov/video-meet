'use client';

import { Button, Spinner } from '@heroui/react';
import { useState } from 'react';
import {
  ApiError,
  retryRecordingProcessing,
  type Recording,
} from '@/shared/api';

interface RetryProcessingButtonProps {
  meetingId: string;
  /** The recording is queued again (`uploaded`). */
  onRetried: (recording: Recording) => void;
  /** It is no longer `failed` (retried in another tab): read it again. */
  onOutdated: () => void;
}

/** "Retry processing" for the owner of a `failed` recording (FR-10). */
export function RetryProcessingButton({
  meetingId,
  onRetried,
  onOutdated,
}: RetryProcessingButtonProps) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const retry = async () => {
    setIsPending(true);
    setError(null);
    try {
      const recording = await retryRecordingProcessing(meetingId);
      onRetried(recording);
    } catch (cause) {
      if (
        cause instanceof ApiError &&
        (cause.status === 409 || cause.status === 404)
      ) {
        onOutdated();
      } else {
        setError('Could not retry the processing. Try again.');
      }
    } finally {
      setIsPending(false);
    }
  };

  return (
    <>
      <Button
        className="min-h-11"
        isPending={isPending}
        variant="primary"
        onPress={() => void retry()}
      >
        {({ isPending: pending }) => (
          <>
            {pending && <Spinner color="current" size="sm" />}
            Retry processing
          </>
        )}
      </Button>
      {error && (
        <p className="basis-full text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
