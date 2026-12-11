// For pages that only work with an account (the portal, a team, the moderator
// page): a guest is sent to sign in, then comes back to this same page (FR-1).
//
//   const { user, isChecking } = useSignInFirst();
//   if (!user) return <p>Loading…</p>;

import { useEffect } from 'react';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { useCurrentUser } from './auth';

/** Who is signed in. While it's null, the page is about to change to /sign-in. */
export function useSignInFirst() {
  const { user, isChecking } = useCurrentUser();
  const navigate = useNavigate();
  const here = useRouterState({ select: (state) => state.location.href });

  useEffect(() => {
    if (!isChecking && !user) {
      void navigate({ to: '/sign-in', search: { redirect: here }, replace: true });
    }
  }, [isChecking, user, here, navigate]);

  return { user, isChecking };
}
