'use client';

import { AlertDialog, Button, Spinner } from '@heroui/react';
import { useRef, useState } from 'react';
import { ApiError, deleteRecording } from '@/shared/api';
import { RECORDING_MAX_SIZE_BYTES } from '@/shared/config';
import { ACCEPT_ATTRIBUTE, checkRecordingFile } from '../model/recording-file';

interface ReplaceRecordingButtonProps {
  meetingId: string;
  /** The file name of the recording that will be deleted. */
  fileName: string;
  /** The old recording is gone: upload `file` in its place. */
  onReplace: (file: File) => void;
}

/**
 * "Replace recording" for the owner (FR-12): choose a file, confirm, then the
 * recording and its file are deleted and the new file is uploaded. A file
 * that would be refused is reported before anything is deleted.
 */
export function ReplaceRecordingButton({
  meetingId,
  fileName,
  onReplace,
}: ReplaceRecordingButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = (file: File) => {
    const check = checkRecordingFile(file, RECORDING_MAX_SIZE_BYTES);
    if (!check.ok) {
      setFileError(check.message);
      return;
    }
    setFileError(null);
    setError(null);
    setChosen(file);
  };

  const replace = async () => {
    if (!chosen) return;
    setIsDeleting(true);
    setError(null);
    try {
      await deleteRecording(meetingId);
    } catch (cause) {
      // Already gone (deleted in another tab): the new file can go up
      if (!(cause instanceof ApiError && cause.status === 404)) {
        setError('Could not delete the current recording. Try again.');
        setIsDeleting(false);
        return;
      }
    }
    const file = chosen;
    setIsDeleting(false);
    setChosen(null);
    onReplace(file);
  };

  return (
    <>
      <Button
        className="min-h-11"
        variant="secondary"
        onPress={() => input.current?.click()}
      >
        Replace recording
      </Button>
      <input
        ref={input}
        accept={ACCEPT_ATTRIBUTE}
        aria-hidden="true"
        className="hidden"
        tabIndex={-1}
        type="file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          // The same file can be chosen again after cancelling
          event.target.value = '';
          if (file) choose(file);
        }}
      />
      {fileError && (
        <p className="basis-full text-sm text-danger" role="alert">
          {fileError}
        </p>
      )}
      <AlertDialog.Backdrop
        // HeroUI turns Escape off by default; keep it unless deleting
        isKeyboardDismissDisabled={isDeleting}
        isOpen={chosen !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setChosen(null);
        }}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[400px]">
            <AlertDialog.Header>
              <AlertDialog.Icon status="warning" />
              <AlertDialog.Heading>Replace the recording?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-2">
              <p>
                <strong className="break-all">{fileName}</strong> will be
                deleted for everyone in the meeting, and{' '}
                <strong className="break-all">{chosen?.name}</strong> uploaded
                instead. This cannot be undone.
              </p>
              {error && (
                <p className="text-sm text-danger" role="alert">
                  {error}
                </p>
              )}
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                className="min-h-11"
                isDisabled={isDeleting}
                slot="close"
                variant="tertiary"
              >
                Keep recording
              </Button>
              <Button
                className="min-h-11"
                isPending={isDeleting}
                variant="danger"
                onPress={() => void replace()}
              >
                {({ isPending }) => (
                  <>
                    {isPending && <Spinner color="current" size="sm" />}
                    Replace recording
                  </>
                )}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </>
  );
}
