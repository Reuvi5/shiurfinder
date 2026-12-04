// The database status page's calls to the server (server: features/db-status/).

import type { DbStatus, StartDatabase } from '@shiurfinder/shared';
import { get, post } from '../../core/api';

/** Is the database up, and what AWS says about it. */
export function fetchDbStatus(): Promise<DbStatus> {
  return get('/db-status');
}

/** Starts the database if it's stopped. `key` is DB_ADMIN_KEY from the server's .env. */
export function startDatabase(key: string): Promise<DbStatus> {
  return post('/db-status/start', { key } satisfies StartDatabase);
}
