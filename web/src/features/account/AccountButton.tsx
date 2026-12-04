// The map header's account corner: the dark mode switch, and "Sign in" for
// a guest or their name (a link to /account) once signed in (FR-2, FR-4).
//
// Signing in from here comes back to the same page (?redirect=).

import { Link, useRouterState } from '@tanstack/react-router';
import { useCurrentUser } from '../../core/auth';
import { useDarkMode } from './useDarkMode';

/**
 * A fixed height, not padding: the ☾ and ☀ are taller than letters, so with
 * padding that button stood higher than the ones beside it.
 */
const BUTTON =
  'h-8 rounded-md border border-slate-300 px-2.5 text-sm leading-[30px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900';

export function AccountButton() {
  const { user, isChecking } = useCurrentUser();
  const here = useRouterState({ select: (state) => state.location.href });
  const [dark, setDark] = useDarkMode();

  return (
    <div className="flex min-w-0 items-center gap-2">
      <button
        type="button"
        onClick={() => setDark(!dark)}
        aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
        title={dark ? 'Light mode' : 'Dark mode'}
        className={`${BUTTON} shrink-0`}
      >
        {dark ? '☀' : '☾'}
      </button>
      {/* Nothing until we know, so a signed-in user doesn't see "Sign in" flash. */}
      {!isChecking &&
        (user ? (
          // min-w-0: lets a long name shorten with "…" instead of pushing out of the row.
          <Link to="/account" className={`${BUTTON} min-w-0 max-w-[9rem] truncate`}>
            {user.name ?? 'Account'}
          </Link>
        ) : (
          <Link
            to="/sign-in"
            search={{ redirect: here }}
            className={`${BUTTON} shrink-0 whitespace-nowrap`}
          >
            Sign in
          </Link>
        ))}
    </div>
  );
}
