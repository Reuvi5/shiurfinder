// A red bar on every page while the database is down, linking to /status.
//
// Shows nothing while the database is up or the check hasn't finished, and
// nothing on /status itself. The check: useDbHealth.ts.

import { Link, useLocation } from '@tanstack/react-router';
import { useDbHealth } from './useDbHealth';

export function DbDownBanner() {
  const { pathname } = useLocation();
  const db = useDbHealth();

  if (pathname === '/status' || db !== 'down') return null;
  return (
    <div role="alert" className="bg-red-600 px-4 py-2 text-center text-sm font-medium text-white">
      The database is down.{' '}
      <Link to="/status" className="underline">
        Check it or start it
      </Link>
    </div>
  );
}
