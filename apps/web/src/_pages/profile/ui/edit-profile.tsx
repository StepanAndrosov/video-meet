'use client';

import { Card, Skeleton } from '@heroui/react';
import { useRequireSession, useSession } from '@/shared/lib/session';
import { useProfile } from '../model/use-profile';
import { BackLink } from './back-link';
import { NameForm } from './name-form';
import { ProfileError } from './profile-error';

export function EditProfile() {
  // The profile is requested only once a stored, unexpired token is found.
  const current = useSession();
  const { state, retry } = useProfile(
    current.status === 'authenticated' ? current.user.sub : null,
  );
  const { session, mustSignIn, signOut } = useRequireSession(
    state.status === 'unauthorized',
  );
  const isReady = session.status === 'authenticated' && !mustSignIn;

  return (
    <div className="flex w-full max-w-lg flex-col items-start gap-3">
      <BackLink href="/profile">Profile</BackLink>
      <h1 className="text-2xl font-semibold">Edit profile</h1>
      {isReady && state.status === 'success' ? (
        <NameForm initialName={state.profile.name} onUnauthorized={signOut} />
      ) : isReady && state.status === 'error' ? (
        <ProfileError onRetry={retry} />
      ) : (
        <NameFormSkeleton />
      )}
    </div>
  );
}

function NameFormSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading profile" className="w-full">
      <Card.Content className="flex flex-col gap-4">
        <Skeleton className="h-5 w-16 rounded-lg" />
        <Skeleton className="h-10 w-full rounded-xl" />
        <Skeleton className="h-4 w-2/3 rounded-lg" />
        <Skeleton className="h-11 w-24 rounded-full" />
      </Card.Content>
    </Card>
  );
}
