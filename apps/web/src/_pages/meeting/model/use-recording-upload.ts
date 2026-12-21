'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  completeRecordingUpload,
  deleteRecording,
  startRecordingUpload,
  type Recording,
  type UploadedPart,
} from '@/shared/api';
import { RECORDING_MAX_SIZE_BYTES } from '@/shared/config';
import { putPart } from '../lib/put-part';
import { checkRecordingFile } from './recording-file';

export type RecordingUploadState =
  /** Nothing is being uploaded; `error` explains why the last file was refused. */
  | { status: 'idle'; error: string | null }
  | { status: 'uploading'; fileName: string; loaded: number; total: number }
  /** Every part is stored; the API joins them. */
  | { status: 'completing'; fileName: string; total: number }
  /** A part failed after its retries or the complete failed. */
  | { status: 'interrupted'; fileName: string; error: string | null }
  | { status: 'cancelling'; fileName: string };

/** Parts sent at the same time. */
const PARALLEL_PARTS = 3;

interface UseRecordingUploadOptions {
  /** The upload finished: the recording is `uploaded`. */
  onUploaded: (recording: Recording) => void;
  /** The upload was cancelled, or a refused start left nothing behind. */
  onCancelled: () => void;
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

/** Why the API refused to start the upload, in words for the owner. */
function startErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        return error.message;
      case 401:
        return 'Your session has expired. Sign in again to upload.';
      case 403:
        return 'Only the owner of the meeting can upload its recording.';
      case 409:
        return 'This meeting already has a recording.';
      case 429:
        return 'You have started too many uploads in the last hour. Try again later.';
    }
  }
  return 'Could not start the upload. Check your connection and try again.';
}

/** `DELETE` that treats a recording already gone as deleted. */
async function discardRecording(meetingId: string): Promise<void> {
  try {
    await deleteRecording(meetingId);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) throw error;
  }
}

/**
 * Uploads the recording of a meeting straight to the storage: checks the
 * file, starts a multipart upload, sends the parts with progress (each retried
 * up to 3 times) and completes it. The upload can be cancelled (abort +
 * `DELETE`); after a failure it can be started again or cancelled. The browser
 * warns before the tab is closed while it runs.
 */
export function useRecordingUpload(
  meetingId: string,
  { onUploaded, onCancelled }: UseRecordingUploadOptions,
) {
  const [state, setState] = useState<RecordingUploadState>({
    status: 'idle',
    error: null,
  });
  const controller = useRef<AbortController | null>(null);
  const file = useRef<File | null>(null);
  /** Whether a recording row exists for the current upload. */
  const started = useRef(false);
  const callbacks = useRef({ onUploaded, onCancelled });
  useEffect(() => {
    callbacks.current = { onUploaded, onCancelled };
  });

  const run = useCallback(
    async (chosen: File) => {
      const check = checkRecordingFile(chosen, RECORDING_MAX_SIZE_BYTES);
      if (!check.ok) {
        setState({ status: 'idle', error: check.message });
        return;
      }

      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      file.current = chosen;
      started.current = false;
      const fileName = chosen.name;
      const total = chosen.size;
      setState({ status: 'uploading', fileName, loaded: 0, total });

      let upload;
      try {
        // Not aborted: once the API has made the row, it must be deleted
        upload = await startRecordingUpload(meetingId, {
          fileName,
          mimeType: check.mimeType,
          size: total,
        });
      } catch (error) {
        if (signal.aborted) return;
        setState({ status: 'idle', error: startErrorMessage(error) });
        // Another tab may have uploaded one: show it
        if (error instanceof ApiError && error.status === 409) {
          callbacks.current.onCancelled();
        }
        return;
      }
      if (signal.aborted) {
        // Cancelled while starting: drop the row the start has just made
        void discardRecording(meetingId)
          .catch(() => undefined)
          .finally(() => callbacks.current.onCancelled());
        return;
      }
      started.current = true;

      const { partSize, parts } = upload.upload;
      const sent = new Map<number, number>();
      const report = () => {
        if (signal.aborted) return;
        let loaded = 0;
        for (const bytes of sent.values()) loaded += bytes;
        setState({ status: 'uploading', fileName, loaded, total });
      };

      try {
        const queue = [...parts];
        const uploaded: UploadedPart[] = [];
        const worker = async () => {
          for (let part = queue.shift(); part; part = queue.shift()) {
            const { partNumber, url } = part;
            const start = (partNumber - 1) * partSize;
            const body = chosen.slice(start, Math.min(start + partSize, total));
            const etag = await putPart(
              url,
              body,
              partNumber,
              (loaded) => {
                sent.set(partNumber, loaded);
                report();
              },
              signal,
            );
            uploaded.push({ partNumber, etag });
          }
        };
        await Promise.all(
          Array.from(
            { length: Math.min(PARALLEL_PARTS, parts.length) },
            worker,
          ),
        );

        setState({ status: 'completing', fileName, total });
        const recording = await completeRecordingUpload(
          meetingId,
          uploaded.sort((a, b) => a.partNumber - b.partNumber),
          signal,
        );
        if (signal.aborted) return;
        started.current = false;
        file.current = null;
        setState({ status: 'idle', error: null });
        callbacks.current.onUploaded(recording);
      } catch (error) {
        if (signal.aborted || isAbort(error)) return;
        // Stop the parts still on their way
        current.abort();
        setState({ status: 'interrupted', fileName, error: null });
      }
    },
    [meetingId],
  );

  /** Starts uploading a chosen or dropped file. */
  const upload = useCallback((chosen: File) => void run(chosen), [run]);

  /** Stops the transfer and drops the recording with its uploaded parts. */
  const cancel = useCallback(async () => {
    const fileName = file.current?.name ?? '';
    controller.current?.abort();
    controller.current = null;
    if (!started.current) {
      setState({ status: 'idle', error: null });
      return;
    }
    setState({ status: 'cancelling', fileName });
    try {
      await discardRecording(meetingId);
    } catch {
      setState({
        status: 'interrupted',
        fileName,
        error:
          'Could not cancel the upload. Check your connection and try again.',
      });
      return;
    }
    started.current = false;
    file.current = null;
    setState({ status: 'idle', error: null });
    callbacks.current.onCancelled();
  }, [meetingId]);

  /** After an interruption: drops what was sent and uploads the file anew. */
  const retry = useCallback(async () => {
    const chosen = file.current;
    if (!chosen) return;
    setState({ status: 'cancelling', fileName: chosen.name });
    try {
      if (started.current) await discardRecording(meetingId);
    } catch {
      setState({
        status: 'interrupted',
        fileName: chosen.name,
        error:
          'Could not restart the upload. Check your connection and try again.',
      });
      return;
    }
    started.current = false;
    await run(chosen);
  }, [meetingId, run]);

  const isTransferring =
    state.status === 'uploading' || state.status === 'completing';

  // FR-5/PRD §8: closing the tab during the upload asks first
  useEffect(() => {
    if (!isTransferring) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isTransferring]);

  // Leaving the page stops the transfer
  useEffect(() => () => controller.current?.abort(), []);

  return {
    state,
    /** An upload is under way or waits for "Retry"/"Cancel". */
    isActive: state.status !== 'idle',
    upload,
    cancel: () => void cancel(),
    retry: () => void retry(),
  };
}

export type RecordingUpload = ReturnType<typeof useRecordingUpload>;
