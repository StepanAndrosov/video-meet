'use client';

import { Alert, Button, Card, Skeleton } from '@heroui/react';
import { useProfile } from '@/entities/user';
import { useRequireSession, useSession } from '@/shared/lib/session';
import { getShownUser } from '../model/shown-user';
import { useMeetings } from '../model/use-meetings';
import { MeetingList } from './meeting-list';
import { ProfileLink, ProfileLinkSkeleton } from './profile-link';

export function HomeDashboard() {
  // Data is requested only once a stored, unexpired token is found.
  const current = useSession();
  const userId = current.status === 'authenticated' ? current.user.sub : null;
  const { state: meetings, retry } = useMeetings(userId);
  const { state: profile } = useProfile(userId);
  const { session, mustSignIn, signOut } = useRequireSession(
    meetings.status === 'unauthorized' || profile.status === 'unauthorized',
  );

  if (session.status !== 'authenticated' || mustSignIn) {
    return <DashboardSkeleton />;
  }

  return (
    <Card className="w-full max-w-lg">
      <Card.Header>
        <ProfileLink user={getShownUser(profile, session.user.login)} />
        <Card.Description className="mt-3">
          Schedule a meeting or join one you are invited to.
        </Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <section
          aria-labelledby="meetings-heading"
          aria-busy={meetings.status === 'loading'}
          className="flex flex-col gap-3"
        >
          <h2 id="meetings-heading" className="text-base font-semibold">
            Your meetings
          </h2>
          {meetings.status === 'success' ? (
            <MeetingList
              currentUserId={session.user.sub}
              meetings={meetings.meetings}
            />
          ) : meetings.status === 'error' ? (
            <Alert role="alert" status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Could not load your meetings.</Alert.Title>
              </Alert.Content>
              <Button
                className="min-h-11"
                variant="danger-soft"
                onPress={retry}
              >
                Retry
              </Button>
            </Alert>
          ) : (
            <MeetingListSkeleton />
          )}
        </section>
        <Button fullWidth className="min-h-11" size="lg">
          Create meeting
        </Button>
      </Card.Content>
      <Card.Footer className="justify-end">
        <Button
          className="min-h-11"
          size="lg"
          variant="tertiary"
          onPress={signOut}
        >
          Sign out
        </Button>
      </Card.Footer>
    </Card>
  );
}

function MeetingListSkeleton() {
  return (
    <div aria-label="Loading meetings" className="flex flex-col gap-2">
      <Skeleton className="h-16 w-full rounded-xl" />
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading" className="w-full max-w-lg">
      <Card.Header className="gap-2">
        <ProfileLinkSkeleton />
        <Skeleton className="h-4 w-full rounded-lg" />
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <Skeleton className="h-6 w-32 rounded-lg" />
        <MeetingListSkeleton />
        <Skeleton className="h-11 w-full rounded-full" />
      </Card.Content>
    </Card>
  );
}
