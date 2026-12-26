import type { Metadata } from 'next';
import { EditProfile } from './edit-profile';

export const editProfileMetadata: Metadata = {
  title: 'Edit profile · Video meetings',
};

export function EditProfilePage() {
  return (
    <main className="flex flex-1 items-start justify-center p-6 sm:items-center">
      <EditProfile />
    </main>
  );
}
