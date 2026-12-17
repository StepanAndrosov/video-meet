'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, getMeetings } from '@/shared/api';

export type MeetingsCount =
  | { status: 'loading' }
  | { status: 'success'; count: number }
  | { status: 'error' }
  | { status: 'unauthorized' };

export function useMeetingsCount(enabled: boolean) {
  const [state, setState] = useState<MeetingsCount>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    getMeetings(controller.signal)
      .then((meetings) =>
        setState({ status: 'success', count: meetings.length }),
      )
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof ApiError && error.status === 401
            ? { status: 'unauthorized' }
            : { status: 'error' },
        );
      });
    return () => controller.abort();
  }, [enabled, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
