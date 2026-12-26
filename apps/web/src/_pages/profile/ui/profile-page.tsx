import type { Metadata } from 'next';
import { ProfileDetails } from './profile-details';

export const profileMetadata: Metadata = {
  title: 'Profile · Video meetings',
};

export function ProfilePage() {
  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:items-center">
      <ProfileDetails />
    </main>
  );
}
