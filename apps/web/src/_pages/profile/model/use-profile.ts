'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { ApiError, getProfile, type Profile } from '@/shared/api';

export type ProfileState =
  | { status: 'loading' }
  | { status: 'success'; profile: Profile }
  | { status: 'error' }
  | { status: 'unauthorized' };

/** Profile of the signed-in user; nothing is requested while `userId` is `null`. */
export function useProfile(userId: string | null) {
  const [state, setState] = useState<ProfileState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Next keeps the state of a page the user left (cacheComponents). Coming back
  // must not show the name from before an edit, or another user's profile.
  useLayoutEffect(() => () => setState({ status: 'loading' }), [userId]);

  useEffect(() => {
    if (userId === null) return;
    const controller = new AbortController();
    getProfile(controller.signal)
      .then((profile) => {
        if (controller.signal.aborted) return;
        setState({ status: 'success', profile });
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
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry };
}
