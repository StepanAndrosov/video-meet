'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  getRecording,
  type Recording,
  type RecordingStatus,
} from '@/shared/api';

export type RecordingState =
  | { status: 'loading' }
  /** `recording` is null when the meeting has none. */
  | { status: 'success'; recording: Recording | null }
  | { status: 'error' }
  | { status: 'unauthorized' };

/** FR-16: at least every 10 s while the file waits for or is in processing. */
export const POLL_INTERVAL_MS = 5_000;

/** Signed URLs are renewed this long before they expire. */
const URL_RENEW_MARGIN_MS = 2 * 60_000;

/** The statuses that change on their own, so the page keeps asking. */
export function isInProgress(status: RecordingStatus): boolean {
  return (
    status === 'uploading' || status === 'uploaded' || status === 'processing'
  );
}

/** Whether the signed URLs of the recording stop working within `marginMs`. */
export function urlsExpire(recording: Recording, marginMs = 0): boolean {
  if (!recording.urlsExpireAt) return false;
  return Date.parse(recording.urlsExpireAt) - Date.now() <= marginMs;
}

/**
 * Every response carries freshly signed URLs. Swapping them would reload the
 * player, so the URLs already shown are kept while they still work.
 */
function keepWorkingUrls(
  previous: RecordingState,
  next: Recording | null,
): Recording | null {
  if (previous.status !== 'success' || !next) return next;
  const shown = previous.recording;
  if (
    !shown ||
    shown.id !== next.id ||
    !shown.playbackUrl ||
    !next.playbackUrl ||
    urlsExpire(shown, URL_RENEW_MARGIN_MS)
  ) {
    return next;
  }
  return {
    ...next,
    playbackUrl: shown.playbackUrl,
    downloadUrl: shown.downloadUrl,
    urlsExpireAt: shown.urlsExpireAt,
  };
}

/** When to ask again: soon while processing, else just before the URLs expire. */
function nextRequestDelay(recording: Recording | null): number | null {
  if (!recording) return null;
  if (isInProgress(recording.status)) return POLL_INTERVAL_MS;
  if (!recording.urlsExpireAt) return null;
  const renewAt = Date.parse(recording.urlsExpireAt) - URL_RENEW_MARGIN_MS;
  return Math.max(renewAt - Date.now(), POLL_INTERVAL_MS);
}

/**
 * The recording of a meeting, read with `GET /meetings/:id/recording` once
 * `enabled`. The request repeats every few seconds while the recording is in
 * progress and stops in `ready`/`failed`; the signed URLs are renewed before
 * they expire. A failed repeat keeps what is shown and tries again later.
 */
export function useRecording(meetingId: string, enabled: boolean) {
  const [state, setState] = useState<RecordingState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  /** Once a recording is shown, a failed request keeps it and tries again. */
  const loaded = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = (delay: number | null) => {
      if (delay !== null) timer = setTimeout(load, delay);
    };

    function load() {
      getRecording(meetingId, controller.signal)
        .then((recording) => {
          if (controller.signal.aborted) return;
          loaded.current = true;
          setState((previous) => ({
            status: 'success',
            recording: keepWorkingUrls(previous, recording),
          }));
          schedule(nextRequestDelay(recording));
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          if (error instanceof ApiError && error.status === 401) {
            setState({ status: 'unauthorized' });
          } else if (loaded.current) {
            schedule(POLL_INTERVAL_MS);
          } else {
            setState({ status: 'error' });
          }
        });
    }

    load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [meetingId, enabled, attempt]);

  /** After an error: show the skeleton and ask again. */
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  /** Ask again in the background, e.g. for new URLs once the player hit expired ones. */
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  /**
   * Shows a recording the page already has (after an upload, `null` after a
   * delete) and asks again from there, so polling follows it.
   */
  const update = useCallback((recording: Recording | null) => {
    loaded.current = true;
    setState({ status: 'success', recording });
    setAttempt((n) => n + 1);
  }, []);

  return { state, retry, refresh, update };
}
