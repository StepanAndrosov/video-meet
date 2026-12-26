'use client';

import {
  Alert,
  Button,
  Card,
  FieldError,
  Form,
  Input,
  Label,
  Spinner,
  TextField,
} from '@heroui/react';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { ApiError, login, saveAccessToken } from '@/shared/api';
import { useLeaveSignal } from '../lib/use-leave-signal';
import {
  LOGIN_MAX,
  PASSWORD_MAX,
  validateRequired,
} from '../model/credentials-rules';

const validateLogin = validateRequired('login');
const validatePassword = validateRequired('password');

export function LoginForm() {
  const router = useRouter();
  const getLeaveSignal = useLeaveSignal();
  const [isPending, setIsPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const credentials = {
      login: String(data.get('login') ?? '').trim(),
      password: String(data.get('password') ?? ''),
    };

    setIsPending(true);
    setFormError(null);
    try {
      const { accessToken } = await login(credentials, getLeaveSignal());
      saveAccessToken(accessToken);
      router.replace('/');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setFormError('Wrong login or password. Check them and try again.');
      } else if (error instanceof ApiError && error.status === 400) {
        setFormError('Check the login and password and try again.');
      } else if (error instanceof ApiError) {
        setFormError('Something went wrong on the server. Try again later.');
      } else {
        setFormError('Could not reach the server. Try again later.');
      }
      setIsPending(false);
    }
  }

  // The error is about the pair of values, so editing either one clears it.
  const clearFormError = () => setFormError(null);

  return (
    <Card className="w-full max-w-sm">
      <Card.Header>
        <Card.Title>Sign in</Card.Title>
        <Card.Description>
          Sign in to schedule and join video meetings.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          {formError ? (
            <Alert role="alert" status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>{formError}</Alert.Title>
              </Alert.Content>
            </Alert>
          ) : null}

          <TextField
            fullWidth
            isRequired
            autoComplete="username"
            maxLength={LOGIN_MAX}
            name="login"
            validate={validateLogin}
            variant="secondary"
            onChange={clearFormError}
          >
            <Label>Login</Label>
            <Input placeholder="your-login" />
            <FieldError />
          </TextField>

          <TextField
            fullWidth
            isRequired
            autoComplete="current-password"
            maxLength={PASSWORD_MAX}
            name="password"
            type="password"
            validate={validatePassword}
            variant="secondary"
            onChange={clearFormError}
          >
            <Label>Password</Label>
            <Input />
            <FieldError />
          </TextField>

          <Button fullWidth isPending={isPending} size="lg" type="submit">
            {({ isPending }) => (
              <>
                {isPending ? <Spinner color="current" size="sm" /> : null}
                {isPending ? 'Signing in…' : 'Sign in'}
              </>
            )}
          </Button>
        </Form>
      </Card.Content>
      <Card.Footer className="justify-center text-sm text-muted">
        <p>
          No account yet?{' '}
          <NextLink
            className="link underline underline-offset-2"
            href="/register"
          >
            Sign up
          </NextLink>
        </p>
      </Card.Footer>
    </Card>
  );
}
