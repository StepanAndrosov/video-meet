'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';
import { clearAccessToken } from '@/shared/api';
import { type Session, useSession } from './use-session';

export interface RequiredSession {
  session: Session;
  /** `true` while the user is being sent to `/login`: render a placeholder. */
  mustSignIn: boolean;
  signOut: () => void;
}

/**
 * Session of a page for signed-in users only. Without a token, with an expired
 * one, or once the page reports that the API rejected it (`unauthorized`), the
 * token is cleared and the user is sent to `/login`.
 */
export function useRequireSession(unauthorized = false): RequiredSession {
  const router = useRouter();
  const session = useSession();
  const mustSignIn = session.status === 'anonymous' || unauthorized;

  const signOut = useCallback(() => {
    clearAccessToken();
    router.replace('/login');
  }, [router]);

  useEffect(() => {
    if (mustSignIn) signOut();
  }, [mustSignIn, signOut]);

  return { session, mustSignIn, signOut };
}
