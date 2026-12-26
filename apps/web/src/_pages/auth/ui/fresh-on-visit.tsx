'use client';

import { Fragment, type ReactNode, useLayoutEffect, useState } from 'react';

/**
 * Starts its content anew when the user leaves the page. Next keeps the state
 * of left pages (cacheComponents): after signing out, the form would still hold
 * the password and be busy with the sign-in that has already succeeded.
 */
export function FreshOnVisit({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((n) => n + 1), []);

  return <Fragment key={visit}>{children}</Fragment>;
}
