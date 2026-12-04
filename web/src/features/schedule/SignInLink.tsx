// What Save and Follow show a guest: a link to /sign-in that comes back to
// this same page afterwards (FR-1), e.g. the map with the same shiur open
// (?shul=&shiur=, map.search.ts). Oriel's sign-in page reads ?redirect=
// (features/account/account.search.ts).

import type { ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';

export function SignInLink({
  className,
  title,
  children,
}: {
  className: string;
  /** the tooltip, e.g. "Sign in to save this shiur" */
  title: string;
  children: ReactNode;
}) {
  const here = useRouterState({ select: (state) => state.location.href });
  return (
    <Link to="/sign-in" search={{ redirect: here }} title={title} className={className}>
      {children}
    </Link>
  );
}
