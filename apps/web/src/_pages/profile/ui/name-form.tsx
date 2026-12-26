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
import { ApiError, updateProfile } from '@/shared/api';
import { validateName } from '../model/name-rules';

interface NameFormProps {
  initialName: string | null;
  onUnauthorized: () => void;
}

type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'error'; message: string };

export function NameForm({ initialName, onUnauthorized }: NameFormProps) {
  const [name, setName] = useState(initialName ?? '');
  const [save, setSave] = useState<SaveState>({ status: 'idle' });
  const isSaving = save.status === 'saving';

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    // Enter in the field submits even while the button is busy
    if (isSaving) return;

    setSave({ status: 'saving' });
    try {
      const profile = await updateProfile({ name });
      setName(profile.name ?? '');
      setSave({ status: 'saved' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onUnauthorized();
        return;
      }
      setSave({ status: 'error', message: getErrorMessage(error) });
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
            }}
          >
            <Label>Name</Label>
            <Input />
            <Description>Leave empty to show your login</Description>
            <FieldError />
          </TextField>

          <div className="flex items-center gap-3">
            <Button isPending={isSaving} size="lg" type="submit">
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
