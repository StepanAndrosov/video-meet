'use client';

import { AlertDialog, Button, Spinner } from '@heroui/react';
import { useState } from 'react';
import { ApiError, deleteRecording } from '@/shared/api';

interface DeleteRecordingButtonProps {
  meetingId: string;
  fileName: string;
  /** The recording and its file are gone. */
  onDeleted: () => void;
}

/** "Delete" for the owner: asks to confirm, then deletes the recording. */
export function DeleteRecordingButton({
  meetingId,
  fileName,
  onDeleted,
}: DeleteRecordingButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setIsDeleting(true);
    setError(null);
    try {
      await deleteRecording(meetingId);
    } catch (cause) {
      // Already gone (deleted in another tab) is what was asked for
      if (!(cause instanceof ApiError && cause.status === 404)) {
        setError('Could not delete the recording. Try again.');
        setIsDeleting(false);
        return;
      }
    }
    setIsDeleting(false);
    setIsOpen(false);
    onDeleted();
  };

  return (
    <>
      <Button
        className="min-h-11"
        variant="danger-soft"
        onPress={() => {
          setError(null);
          setIsOpen(true);
        }}
      >
        Delete recording
      </Button>
      <AlertDialog.Backdrop
        // HeroUI turns Escape off by default; keep it unless deleting
        isKeyboardDismissDisabled={isDeleting}
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setIsOpen(open);
        }}
      >
        <AlertDialog.Container>
          <AlertDialog.Dialog className="sm:max-w-[400px]">
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>Delete the recording?</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-2">
              <p>
                <strong className="break-all">{fileName}</strong> will be
                deleted for everyone in the meeting. This cannot be undone.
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
                onPress={() => void remove()}
              >
                {({ isPending }) => (
                  <>
                    {isPending && <Spinner color="current" size="sm" />}
                    Delete recording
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
