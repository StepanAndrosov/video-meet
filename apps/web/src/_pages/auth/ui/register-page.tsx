import type { Metadata } from 'next';
import { FreshOnVisit } from './fresh-on-visit';
import { RegisterForm } from './register-form';

export const registerMetadata: Metadata = {
  title: 'Sign up · Video meetings',
};

export function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <FreshOnVisit>
        <RegisterForm />
      </FreshOnVisit>
    </main>
  );
}
