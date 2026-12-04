// A red bar on every page while the database is down, linking to /status.
//
// Uses GET /health (not /db-status), so visitors browsing the site never make
// the server call AWS. Shows nothing while the database is up or the check
// hasn't finished, and nothing on /status itself.

import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
import { get } from '../../core/api';

const REFRESH_MS = 60_000;

export function DbDownBanner() {
  const { pathname } = useLocation();
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => get<{ db: 'up' | 'down' }>('/health'),
    refetchInterval: REFRESH_MS,
    retry: false,
  });

  if (pathname === '/status' || health.data?.db !== 'down') return null;
  return (
    <div role="alert" className="bg-red-600 px-4 py-2 text-center text-sm font-medium text-white">
      The database is down.{' '}
      <Link to="/status" className="underline">
        Check it or start it
      </Link>
    </div>
  );
}
