'use client';

import { Alert, Button, Card, Skeleton } from '@heroui/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { clearAccessToken } from '@/shared/api';
import { useMeetingsCount } from '../model/use-meetings-count';
import { useSession } from '../model/use-session';

const meetingsPlural = new Intl.PluralRules('en');

function formatMeetings(count: number): string {
  return `${count} ${meetingsPlural.select(count) === 'one' ? 'meeting' : 'meetings'}`;
}

export function HomeDashboard() {
  const router = useRouter();
  const session = useSession();
  const isAuthenticated = session.status === 'authenticated';
  const { state: meetings, retry } = useMeetingsCount(isAuthenticated);

  // No token, an expired one, or one the API rejects: back to sign in.
  const mustSignIn =
    session.status === 'anonymous' || meetings.status === 'unauthorized';
  useEffect(() => {
    if (!mustSignIn) return;
    clearAccessToken();
    router.replace('/login');
  }, [mustSignIn, router]);

  function handleLogout() {
    clearAccessToken();
    router.replace('/login');
  }

  if (!isAuthenticated || mustSignIn) {
    return <DashboardSkeleton />;
  }

  return (
    <Card className="w-full max-w-md">
      <Card.Header>
        <Card.Title className="text-xl wrap-break-word">
          Welcome, {session.user.login}
        </Card.Title>
        <Card.Description>
          Schedule a meeting or join one you are invited to.
        </Card.Description>
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <section
          aria-labelledby="meetings-count-label"
          aria-live="polite"
          aria-busy={meetings.status === 'loading'}
          className="rounded-xl bg-surface-secondary p-4"
        >
          <p id="meetings-count-label" className="text-sm text-muted">
            Your meetings
          </p>
          {meetings.status === 'success' ? (
            <p className="text-3xl font-semibold tabular-nums">
              {formatMeetings(meetings.count)}
            </p>
          ) : meetings.status === 'error' ? (
            <Alert className="mt-2" role="alert" status="danger">
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title>Could not load your meetings.</Alert.Title>
              </Alert.Content>
              <Button variant="danger-soft" onPress={retry}>
                Retry
              </Button>
            </Alert>
          ) : (
            <Skeleton className="mt-2 h-9 w-32 rounded-lg" />
          )}
        </section>
        <Button fullWidth size="lg">
          Create meeting
        </Button>
      </Card.Content>
      <Card.Footer className="justify-end">
        <Button size="lg" variant="tertiary" onPress={handleLogout}>
          Sign out
        </Button>
      </Card.Footer>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <Card aria-busy="true" aria-label="Loading" className="w-full max-w-md">
      <Card.Header className="gap-2">
        <Skeleton className="h-7 w-2/3 rounded-lg" />
        <Skeleton className="h-4 w-full rounded-lg" />
      </Card.Header>
      <Card.Content className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-10 w-full rounded-full" />
      </Card.Content>
    </Card>
  );
}
