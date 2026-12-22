'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError, getMeeting, type Meeting } from '@/shared/api';

export type MeetingState =
  | { status: 'loading' }
  | { status: 'success'; meeting: Meeting }
  /** The meeting does not exist, the user has no access, or the id is malformed. */
  | { status: 'not-found' }
  | { status: 'error' }
  | { status: 'unauthorized' };

function toFailure(error: unknown): MeetingState {
  if (!(error instanceof ApiError)) return { status: 'error' };
  if (error.status === 401) return { status: 'unauthorized' };
  // The API answers `404` for someone else's meeting and `400` for an id that is not a UUID.
  if (error.status === 404 || error.status === 400) {
    return { status: 'not-found' };
  }
  return { status: 'error' };
}

export function useMeeting(id: string, enabled: boolean) {
  const [state, setState] = useState<MeetingState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    getMeeting(id, controller.signal)
      .then((meeting) => setState({ status: 'success', meeting }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState(toFailure(error));
      });
    return () => controller.abort();
  }, [id, enabled, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
