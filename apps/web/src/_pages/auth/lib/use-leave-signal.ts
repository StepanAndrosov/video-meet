'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Gives a signal for a request that is aborted when the user leaves the page:
 * a sign-in they walked away from must not replace a session started since.
 */
export function useLeaveSignal(): () => AbortSignal {
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  return useCallback(() => {
    controller.current = new AbortController();
    return controller.current.signal;
  }, []);
}
