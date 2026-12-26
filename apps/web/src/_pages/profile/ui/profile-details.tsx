'use client';

import { Card, Skeleton, buttonVariants } from '@heroui/react';
import NextLink from 'next/link';
import { UserAvatar, getDisplayName } from '@/entities/user';
import type { Profile } from '@/shared/api';
import { useRequiredProfile } from '../model/use-profile';
import { BackLink } from './back-link';
import { ProfileError } from './profile-error';

export function ProfileDetails() {
  const { state, retry } = useRequiredProfile();

  return (
    <div className="flex w-full max-w-lg flex-col items-start gap-3">
      <BackLink href="/">Home</BackLink>
      {state.status === 'success' ? (
        <ProfileCard profile={state.profile} />
      ) : state.status === 'error' ? (
        <ProfileError onRetry={retry} />
      ) : (
        <ProfileSkeleton />
      )}
    </div>
  );
}

function ProfileCard({ profile }: { profile: Profile }) {
  return (
    <Card className="w-full">
      <Card.Content className="flex flex-row items-center gap-4">
        <UserAvatar className="size-16" size="lg" user={profile} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-2xl font-semibold wrap-anywhere">
            {getDisplayName(profile)}
          </h1>
          <p className="text-muted wrap-anywhere">Login: {profile.login}</p>
        </div>
      </Card.Content>
      <Card.Footer>
        <NextLink
          className={`${buttonVariants({ fullWidth: true, size: 'lg' })} min-h-11`}
          href="/profile/edit"
        >
          Edit profile
        </NextLink>
      </Card.Footer>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading profile" className="w-full">
      <Card.Content className="flex flex-row items-center gap-4">
        <Skeleton className="size-16 shrink-0 rounded-3xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-7 w-2/3 rounded-lg" />
          <Skeleton className="h-5 w-1/2 rounded-lg" />
        </div>
      </Card.Content>
      <Card.Footer>
        <Skeleton className="h-11 w-full rounded-full" />
      </Card.Footer>
    </Card>
  );
}
