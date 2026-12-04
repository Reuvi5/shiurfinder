// Is the database up? From GET /health, checked every minute. The red bar
// (DbDownBanner) and the account page's button (DbStatusButton) share it, so
// they make one call between them.
//
// Uses /health, not /db-status, so visitors never make the server call AWS.

import { useQuery } from '@tanstack/react-query';
import { get } from '../../core/api';

const REFRESH_MS = 60_000;

/** 'up', 'down', or null while checking or when the server didn't answer. */
export function useDbHealth(): 'up' | 'down' | null {
  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => get<{ db: 'up' | 'down' }>('/health'),
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  return health.data?.db ?? null;
}
