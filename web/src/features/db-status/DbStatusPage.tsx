// /status: is the AWS database up, and a Start button when it's stopped.
//
// Checks again every 15 seconds, so after Start you can watch it come up.
// Start asks for the admin key (DB_ADMIN_KEY), since nobody can sign in while
// the database is down. Words for each state: db-status.format.ts.

import { type FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { messageFor } from '../../core/api';
import { AuthShell, BUTTON, ErrorBox, FIELD, Field } from '../account/AuthShell';
import { fetchDbStatus, startDatabase } from './db-status.api';
import { describeStatus, type StatusTone } from './db-status.format';

const REFRESH_MS = 15_000;
const QUERY_KEY = ['db-status'];

const TONE_STYLE: Record<StatusTone, string> = {
  good: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  busy: 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  bad: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
};

export function DbStatusPage() {
  const queryClient = useQueryClient();
  const [key, setKey] = useState('');
  const status = useQuery({
    queryKey: QUERY_KEY,
    queryFn: fetchDbStatus,
    refetchInterval: REFRESH_MS,
  });
  const start = useMutation({
    mutationFn: () => startDatabase(key),
    onSuccess: (next) => {
      setKey('');
      queryClient.setQueryData(QUERY_KEY, next);
    },
  });

  function onStart(event: FormEvent) {
    event.preventDefault();
    start.mutate();
  }

  if (status.isLoading) {
    return (
      <AuthShell title="Database status">
        <p className="text-sm text-slate-500">Checking…</p>
      </AuthShell>
    );
  }
  if (!status.data) {
    // The server itself didn't answer, so it can't tell us about the database.
    return (
      <AuthShell title="Database status">
        <ErrorBox message={`Can't reach the server. ${messageFor(status.error)}`} />
      </AuthShell>
    );
  }

  const summary = describeStatus(status.data);
  return (
    <AuthShell title="Database status">
      <div role="status" className={`space-y-1 rounded-lg p-4 ${TONE_STYLE[summary.tone]}`}>
        <p className="font-semibold">{summary.headline}</p>
        {summary.detail && <p className="text-sm">{summary.detail}</p>}
      </div>

      <dl className="grid grid-cols-2 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
        <dt>Server can query it</dt>
        <dd>{status.data.reachable ? 'Yes' : 'No'}</dd>
        <dt>AWS says</dt>
        <dd>{status.data.awsState ?? 'unknown'}</dd>
        {status.data.instanceId && (
          <>
            <dt>Database</dt>
            <dd>{status.data.instanceId}</dd>
          </>
        )}
      </dl>

      {status.data.canStart && (
        <form onSubmit={onStart} className="space-y-4">
          <ErrorBox message={start.error ? messageFor(start.error) : null} />
          <Field label="Admin key">
            <input
              type="password"
              required
              autoComplete="off"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              className={FIELD}
            />
          </Field>
          <button type="submit" disabled={start.isPending} className={BUTTON}>
            {start.isPending ? 'Starting…' : 'Start the database'}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
