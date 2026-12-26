'use client';

import { useProfile, type ProfileState } from '@/entities/user';
import { useRequireSession, useSession } from '@/shared/lib/session';

/**
 * Profile for the pages of signed-in users only: anyone else is sent to
 * `/login`, and the state stays `loading` meanwhile.
 */
export function useRequiredProfile() {
  // The profile is requested only once a stored, unexpired token is found.
  const current = useSession();
  const { state: profile, retry } = useProfile(
    current.status === 'authenticated' ? current.user.sub : null,
  );
  const { session, mustSignIn, signOut } = useRequireSession(
    profile.status === 'unauthorized',
  );
  const state: ProfileState =
    session.status === 'authenticated' && !mustSignIn
      ? profile
      : { status: 'loading' };

  return { state, retry, signOut };
}
