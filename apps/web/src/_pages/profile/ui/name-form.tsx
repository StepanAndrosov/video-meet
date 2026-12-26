'use client';

import {
  Alert,
  Button,
  Card,
  Description,
  FieldError,
  Form,
  Input,
  Label,
  Spinner,
  TextField,
} from '@heroui/react';
import { type SyntheticEvent, useState } from 'react';
import { ApiError, getAccessToken, updateProfile } from '@/shared/api';
import { validateName } from '../model/name-rules';

/** A name that could not be saved, and why. */
export interface FailedSave {
  name: string;
  message: string;
}

interface NameFormProps {
  initialName: string | null;
  /** Shown again when the save failed after the user had left the page. */
  failedSave: FailedSave | null;
  onFailedSaveChange: (failedSave: FailedSave | null) => void;
  onUnauthorized: () => void;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'error'; message: string };

export function NameForm({
  initialName,
  failedSave,
  onFailedSaveChange,
  onUnauthorized,
}: NameFormProps) {
  const [name, setName] = useState(failedSave?.name ?? initialName ?? '');
  const [save, setSave] = useState<SaveState>(
    failedSave
      ? { status: 'error', message: failedSave.message }
      : { status: 'idle' },
  );
  const isSaving = save.status === 'saving';

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    // Enter in the field submits even while the button is busy
    if (isSaving) return;

    setSave({ status: 'saving' });
    onFailedSaveChange(null);
    const token = getAccessToken();
    try {
      const profile = await updateProfile({ name });
      setName(profile.name ?? '');
      setSave({ status: 'saved' });
    } catch (error) {
      // A late 401 for an old token must not end a session started since then
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        getAccessToken() === token
      ) {
        onUnauthorized();
        return;
      }
      const message = getErrorMessage(error);
      setSave({ status: 'error', message });
      onFailedSaveChange({ name, message });
    }
  }

  return (
    <Card className="w-full">
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          {save.status === 'error' ? (
            <Alert role="alert" status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{save.message}</Alert.Title>
              </Alert.Content>
            </Alert>
          ) : null}

          <TextField
            fullWidth
            autoComplete="name"
            isReadOnly={isSaving}
            name="name"
            validate={validateName}
            value={name}
            variant="secondary"
            onChange={(value) => {
              setName(value);
              setSave({ status: 'idle' });
              onFailedSaveChange(null);
            }}
          >
            <Label>Name</Label>
            <Input className="min-h-11" />
            <Description>Leave empty to show your login</Description>
            <FieldError />
          </TextField>

          <div className="flex items-center gap-3">
            <Button
              className="min-h-11"
              isPending={isSaving}
              size="lg"
              type="submit"
            >
              {isSaving ? <Spinner color="current" size="sm" /> : null}
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
            {/* Always in the DOM: a live region added with its text may stay silent */}
            <p className="text-sm font-medium" role="status">
              {save.status === 'saved' ? 'Name saved' : null}
            </p>
          </div>
        </Form>
      </Card.Content>
    </Card>
  );
}

function getErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Could not reach the server. Try again later.';
  }
  return error.status === 400
    ? 'Check the name and try again.'
    : 'Something went wrong on the server. Try again later.';
}
