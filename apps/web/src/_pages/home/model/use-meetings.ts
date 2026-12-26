'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ApiError, getMeetings, type Meeting } from '@/shared/api';

export type MeetingsState =
  | { status: 'loading' }
  | { status: 'success'; userId: string; meetings: Meeting[] }
  | { status: 'error' }
  | { status: 'unauthorized' };

const LOADING: MeetingsState = { status: 'loading' };

/** Meetings of the signed-in user; nothing is requested while `userId` is `null`. */
export function useMeetings(userId: string | null) {
  const [state, setState] = useState<MeetingsState>(LOADING);
  const [attempt, setAttempt] = useState(0);

  // Next keeps the state of a page the user left (cacheComponents). The list
  // may stay, but an old 401 would sign the user out again right after sign-in.
  useLayoutEffect(
    () => () =>
      setState((last) => (last.status === 'success' ? last : LOADING)),
    [],
  );

  useEffect(() => {
    if (userId === null) return;
    const controller = new AbortController();
    getMeetings(controller.signal)
      .then((meetings) => {
        if (controller.signal.aborted) return;
        setState({ status: 'success', userId, meetings });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof ApiError && error.status === 401
            ? { status: 'unauthorized' }
            : { status: 'error' },
        );
      });
    return () => controller.abort();
  }, [userId, attempt]);

  const retry = useCallback(() => {
    setState(LOADING);
    setAttempt((n) => n + 1);
  }, []);

  // The kept list may belong to the previous user of this tab
  const isForeign = state.status === 'success' && state.userId !== userId;
  return { state: isForeign ? LOADING : state, retry };
}
