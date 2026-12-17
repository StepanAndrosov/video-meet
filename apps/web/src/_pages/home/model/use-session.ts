'use client';

import { useMemo, useSyncExternalStore } from 'react';
import {
  type AccessTokenPayload,
  getAccessToken,
  readAccessToken,
  subscribeAccessToken,
} from '@/shared/api';

export type Session =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; user: AccessTokenPayload };

// The token lives in localStorage, so the server render does not know it yet.
const getServerToken = () => undefined;

export function useSession(): Session {
  const token = useSyncExternalStore(
    subscribeAccessToken,
    getAccessToken,
    getServerToken,
  );
  return useMemo(() => {
    if (token === undefined) return { status: 'loading' };
    const user = token ? readAccessToken(token) : null;
    return user ? { status: 'authenticated', user } : { status: 'anonymous' };
  }, [token]);
}
