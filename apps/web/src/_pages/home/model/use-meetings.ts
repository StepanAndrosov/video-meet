'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, getMeetings, type Meeting } from '@/shared/api';

export type MeetingsState =
  | { status: 'loading' }
  | { status: 'success'; meetings: Meeting[] }
  | { status: 'error' }
  | { status: 'unauthorized' };

export function useMeetings(enabled: boolean) {
  const [state, setState] = useState<MeetingsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    getMeetings(controller.signal)
      .then((meetings) => setState({ status: 'success', meetings }))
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
