// Publisher portal: post a weekly or featured shiur (FR-20, UC-2).
//
// Needs sign-in. Offers the shuls the user is on the team of (FR-18), and
// posting as their own maggid shiur at any approved shul (FR-19). Someone on
// no team is pointed to "Become a publisher" (FR-17).
//
// After saving, every cached map search is thrown away, so going back to the
// map shows the new shiur straight away instead of after the next refresh.

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { NewShiur, NewShiurResult } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { useSignInFirst } from '../../core/useSignInFirst';
import { createShiur, fetchPortalOptions } from './portal.api';
import { ShiurForm } from './ShiurForm';

export function PortalPage() {
  const queryClient = useQueryClient();
  const { user } = useSignInFirst();
  const [posted, setPosted] = useState<{
    title: string;
    result: NewShiurResult;
    waiting: boolean;
  } | null>(null);

  const options = useQuery({
    // Starts with the user's id: each person sees only their own shuls (NFR-5).
    queryKey: [user?.id, 'portal-options'],
    queryFn: fetchPortalOptions,
    staleTime: 5 * 60_000,
    enabled: user !== null,
  });

  const save = useMutation({
    mutationFn: createShiur,
    onSuccess: (result, shiur: NewShiur) => {
      const shul = options.data?.shuls.find((choice) => choice.id === shiur.shul.id);
      setPosted({ title: shiur.title, result, waiting: shul?.approved === false });
      // The map, side panel, filter choices and shul pages all read these.
      void queryClient.invalidateQueries();
      window.scrollTo({ top: 0 });
    },
  });

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/" className="text-sm font-medium text-sky-700 underline dark:text-sky-400">
          ← Back to the map
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">Post a shiur</h1>
        <p className="text-sm text-slate-500">
          It shows up on the map as soon as you post it (if it's in the next 7 days and the shul is
          approved).
        </p>
      </div>

      {(!user || options.isLoading) && <p className="text-slate-500">Loading…</p>}
      {options.error && <p className="text-red-600">{messageFor(options.error)}</p>}

      {options.data &&
      options.data.myMaggideiShiur.length === 0 &&
      !options.data.shuls.some((shul) => shul.asShul) ? (
        <NoShuls />
      ) : posted ? (
        <Posted
          title={posted.title}
          result={posted.result}
          waiting={posted.waiting}
          onAnother={() => {
            setPosted(null);
            save.reset();
          }}
        />
      ) : (
        options.data && (
          <ShiurForm
            options={options.data}
            saving={save.isPending}
            error={save.error}
            onSubmit={(shiur) => save.mutate(shiur)}
          />
        )
      )}
    </main>
  );
}

/** Someone on no shul's team: how to get one. */
function NoShuls() {
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-4 text-sm dark:border-slate-800">
      <p>You can post shiurim once you're on a shul's or maggid shiur's team.</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Run a shul, or give shiurim yourself?{' '}
          <Link
            to="/become-publisher"
            className="font-medium text-sky-700 underline dark:text-sky-400"
          >
            Ask to be added
          </Link>{' '}
          and a moderator will approve it.
        </li>
        <li>Helping a shul that's already here? Ask its admin to invite you.</li>
      </ul>
    </div>
  );
}

/** Shown after saving: where to see the new shiur. */
function Posted({
  title,
  result,
  waiting,
  onAnother,
}: {
  title: string;
  result: NewShiurResult;
  /** the shul isn't approved yet, so the shiur isn't on the map yet */
  waiting: boolean;
  onAnother: () => void;
}) {
  const dates = result.occurrenceCount === 1 ? '1 date' : `${result.occurrenceCount} dates`;

  return (
    <div className="space-y-4 rounded-lg bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
      <p>
        <strong>{title}</strong> is posted ({dates}).
        {waiting && ' It shows on the map once a moderator approves the shul.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to="/"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
        >
          See it on the map
        </Link>
        <Link
          to="/shiur/$id"
          params={{ id: result.firstOccurrenceId }}
          className="rounded-md border border-emerald-700/30 px-3 py-1.5 text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900"
        >
          Open the shiur page
        </Link>
        <button
          type="button"
          onClick={onAnother}
          className="rounded-md border border-emerald-700/30 px-3 py-1.5 text-sm font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900"
        >
          Post another
        </button>
      </div>
    </div>
  );
}
