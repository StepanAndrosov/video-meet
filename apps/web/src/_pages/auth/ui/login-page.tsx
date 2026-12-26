import type { Metadata } from 'next';
import { FreshOnVisit } from './fresh-on-visit';
import { LoginForm } from './login-form';

export const loginMetadata: Metadata = {
  title: 'Sign in · Video meetings',
};

export function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <FreshOnVisit>
        <LoginForm />
      </FreshOnVisit>
    </main>
  );
}
