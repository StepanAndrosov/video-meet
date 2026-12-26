'use client';

import { Card, Skeleton } from '@heroui/react';
import { useState } from 'react';
import { useRequireSession, useSession } from '@/shared/lib/session';
import { useProfile } from '../model/use-profile';
import { BackLink } from './back-link';
import { type FailedSave, NameForm } from './name-form';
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
  // Kept here because the form unmounts when the user leaves the page. The next
  // user of this tab must not see it, so it remembers whose save it was.
  const [failed, setFailed] = useState<{
    userId: string;
    save: FailedSave;
  } | null>(null);

  return (
    <div className="flex w-full max-w-lg flex-col items-start gap-3">
      <BackLink href="/profile">Profile</BackLink>
      <h1 className="text-2xl font-semibold">Edit profile</h1>
      {isReady && state.status === 'success' ? (
        <NameForm
          failedSave={failed?.userId === state.profile.id ? failed.save : null}
          initialName={state.profile.name}
          onFailedSaveChange={(save) =>
            setFailed(save && { userId: state.profile.id, save })
          }
          onUnauthorized={signOut}
        />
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
        <div className="flex flex-col gap-1">
          <Skeleton className="h-5 w-16 rounded-lg" />
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-4 w-2/3 rounded-lg" />
        </div>
        <Skeleton className="h-11 w-24 rounded-full" />
      </Card.Content>
    </Card>
  );
}
