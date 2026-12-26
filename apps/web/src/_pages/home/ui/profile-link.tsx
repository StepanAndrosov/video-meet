import { Skeleton } from '@heroui/react';
import NextLink from 'next/link';
import { UserAvatar, getDisplayName, type UserName } from '@/entities/user';

/** Greeting that opens the profile; the link works while `user` still loads. */
export function ProfileLink({ user }: { user: UserName | null }) {
  return (
    <NextLink
      aria-busy={user === null}
      className="-m-2 flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-surface-secondary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      href="/profile"
    >
      {user ? (
        <UserAvatar className="size-12 shrink-0" size="lg" user={user} />
      ) : (
        <AvatarSkeleton />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {user ? (
          <h1 className="text-xl font-semibold wrap-anywhere">
            Welcome, {getDisplayName(user)}
          </h1>
        ) : (
          <NameSkeleton />
        )}
        <span className="text-sm text-muted">View profile</span>
      </div>
    </NextLink>
  );
}

/** The same shape without a link, until the session is known. */
export function ProfileLinkSkeleton() {
  return (
    <div className="flex items-center gap-3">
      <AvatarSkeleton />
      <div className="flex flex-1 flex-col gap-1">
        <NameSkeleton />
        <Skeleton className="h-4 w-20 rounded-lg" />
      </div>
    </div>
  );
}

function AvatarSkeleton() {
  return <Skeleton className="size-12 shrink-0 rounded-3xl" />;
}

function NameSkeleton() {
  return <Skeleton className="h-7 w-2/3 rounded-lg" />;
}
