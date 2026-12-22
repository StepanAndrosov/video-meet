'use client';

import { buttonVariants } from '@heroui/react';
import { useRef, useState, type SyntheticEvent } from 'react';
import type { Recording } from '@/shared/api';
import { urlsExpire } from '../model/use-recording';

type PlaybackProblem = 'unsupported' | 'failed';

interface RecordingPlayerProps {
  /** Has `playbackUrl` and `downloadUrl`. */
  recording: Recording;
  onUrlsExpired: () => void;
}

/**
 * `<video>` or `<audio>` by the MIME type, and a "Download" link. When the
 * browser cannot play the file (e.g. `mov` in Firefox) only the link is left.
 * Renewed URLs reload the element; it resumes where it was.
 */
export function RecordingPlayer({
  recording,
  onUrlsExpired,
}: RecordingPlayerProps) {
  const [problem, setProblem] = useState<PlaybackProblem | null>(null);
  const position = useRef({ time: 0, playing: false });
  const isAudio = recording.mimeType.startsWith('audio/');
  const src = recording.playbackUrl ?? undefined;

  const handleError = (event: SyntheticEvent<HTMLMediaElement>) => {
    // Storage refuses expired signed URLs, which the element reports as an error.
    if (urlsExpire(recording)) {
      onUrlsExpired();
      return;
    }
    const code = event.currentTarget.error?.code;
    setProblem(
      code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED
        ? 'unsupported'
        : 'failed',
    );
  };

  const media = {
    src,
    controls: true,
    preload: 'metadata',
    onError: handleError,
    onTimeUpdate: (event: SyntheticEvent<HTMLMediaElement>) => {
      position.current.time = event.currentTarget.currentTime;
    },
    onPlay: () => {
      position.current.playing = true;
    },
    onPause: () => {
      position.current.playing = false;
    },
    onLoadedMetadata: (event: SyntheticEvent<HTMLMediaElement>) => {
      const element = event.currentTarget;
      const { time, playing } = position.current;
      if (time > 0) element.currentTime = time;
      if (playing) void element.play().catch(() => undefined);
    },
  } as const;

  return (
    <div className="flex flex-col items-start gap-3">
      {problem ? (
        <p className="text-sm text-muted" role="note">
          {problem === 'unsupported'
            ? 'Playback is not available in this browser. Download the file to watch it.'
            : 'The recording could not be played. Download the file to watch it.'}
        </p>
      ) : isAudio ? (
        <audio
          {...media}
          aria-label={`Recording ${recording.fileName}`}
          className="w-full"
        />
      ) : (
        <video
          {...media}
          aria-label={`Recording ${recording.fileName}`}
          className="aspect-video w-full rounded-lg bg-black"
          playsInline
        />
      )}
      {recording.downloadUrl && (
        <a
          className={`${buttonVariants({ size: 'md', variant: problem ? 'primary' : 'secondary' })} min-h-11`}
          download={recording.fileName}
          href={recording.downloadUrl}
          onClick={(event) => {
            // After a long sleep of the tab the link may be stale: renew it instead.
            if (urlsExpire(recording)) {
              event.preventDefault();
              onUrlsExpired();
            }
          }}
        >
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            viewBox="0 0 24 24"
          >
            <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" />
          </svg>
          Download
        </a>
      )}
    </div>
  );
}
