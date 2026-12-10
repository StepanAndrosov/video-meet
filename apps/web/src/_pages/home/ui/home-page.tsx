import type { Metadata } from 'next';
import { HomeDashboard } from './home-dashboard';

export const homeMetadata: Metadata = {
  title: 'Home · Video meetings',
};

export function HomePage() {
  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:items-center">
      <HomeDashboard />
    </main>
  );
}
