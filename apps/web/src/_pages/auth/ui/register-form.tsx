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
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { ApiError, register, saveAccessToken } from '@/shared/api';
import { useLeaveSignal } from '../lib/use-leave-signal';
import {
  LOGIN_MAX,
  LOGIN_MIN,
  PASSWORD_MAX,
  PASSWORD_MIN,
  validateLogin,
  validatePassword,
  validatePasswordConfirmation,
} from '../model/credentials-rules';

type FieldErrors = Partial<Record<'login' | 'password', string>>;

export function RegisterForm() {
  const router = useRouter();
  const getLeaveSignal = useLeaveSignal();
  const [password, setPassword] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const login = String(data.get('login') ?? '').trim();

    setIsPending(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const { accessToken } = await register(
        { login, password },
        getLeaveSignal(),
      );
      saveAccessToken(accessToken);
      router.replace('/');
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setFieldErrors({ login: 'This login is already taken' });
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

  return (
    <Card className="w-full max-w-sm">
      <Card.Header>
        <Card.Title>Create an account</Card.Title>
        <Card.Description>
          Sign up to schedule and join video meetings.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <Form
          className="flex flex-col gap-4"
          validationErrors={fieldErrors}
          onSubmit={handleSubmit}
        >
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
          >
            <Label>Login</Label>
            <Input placeholder="your-login" />
            <Description>
              {LOGIN_MIN}–{LOGIN_MAX} characters
            </Description>
            <FieldError />
          </TextField>

          <TextField
            fullWidth
            isRequired
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            name="password"
            type="password"
            validate={validatePassword}
            value={password}
            variant="secondary"
            onChange={setPassword}
          >
            <Label>Password</Label>
            <Input />
            <Description>
              {PASSWORD_MIN}–{PASSWORD_MAX} characters
            </Description>
            <FieldError />
          </TextField>

          <TextField
            fullWidth
            isRequired
            autoComplete="new-password"
            name="confirmPassword"
            type="password"
            validate={(value) => validatePasswordConfirmation(value, password)}
            variant="secondary"
          >
            <Label>Confirm password</Label>
            <Input />
            <FieldError />
          </TextField>

          <Button fullWidth isPending={isPending} size="lg" type="submit">
            {({ isPending }) => (
              <>
                {isPending ? <Spinner color="current" size="sm" /> : null}
                {isPending ? 'Creating account…' : 'Sign up'}
              </>
            )}
          </Button>
        </Form>
      </Card.Content>
      <Card.Footer className="justify-center text-sm text-muted">
        <p>
          Already have an account?{' '}
          <NextLink className="link underline underline-offset-2" href="/login">
            Sign in
          </NextLink>
        </p>
      </Card.Footer>
    </Card>
  );
}
