import type { Metadata } from 'next';
import { RegisterForm } from './register-form';

export const registerMetadata: Metadata = {
  title: 'Sign up · Video meetings',
};

export function RegisterPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <RegisterForm />
    </main>
  );
}
