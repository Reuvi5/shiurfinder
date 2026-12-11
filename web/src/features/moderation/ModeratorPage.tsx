// /moderator: approve or reject new shuls and maggidei shiur (FR-23, FR-17).
// Only moderators (User.isModerator) can use it; the server checks too (NFR-4).
//
// Each request shows the contact to check it with (a phone number, official
// email or website). Approving puts it on the map right away; rejecting
// removes it. Either way its admins get an email.

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import type { PendingPublisher } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { useSignInFirst } from '../../core/useSignInFirst';
import { ErrorBox, FIELD, LINK } from '../account/AuthShell';
import { approve, pendingKey, reject, usePending } from './moderation.api';

export function ModeratorPage() {
  const { user } = useSignInFirst();
  const isModerator = user?.isModerator === true;
  const pending = usePending(user?.id, isModerator);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/account" className={`text-sm ${LINK}`}>
          ← Back to my account
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">Waiting for approval</h1>
      </div>

      {!user && <p className="text-slate-500">Loading…</p>}
      {user && !isModerator && (
        <ErrorBox message="Only ShiurFinder moderators can see this page." />
      )}
      {pending.isLoading && <p className="text-slate-500">Loading…</p>}
      <ErrorBox message={pending.error ? messageFor(pending.error) : null} />
      {pending.data?.length === 0 && <p className="text-slate-500">Nothing is waiting.</p>}
      {pending.data?.map((request) => (
        <RequestCard key={request.id} request={request} userId={user?.id} />
      ))}
    </main>
  );
}

function RequestCard({ request, userId }: { request: PendingPublisher; userId?: string }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const done = () => queryClient.invalidateQueries({ queryKey: pendingKey(userId) });

  const yes = useMutation({ mutationFn: () => approve(request.id), onSuccess: done });
  const no = useMutation({ mutationFn: () => reject(request.id, reason.trim()), onSuccess: done });
  const busy = yes.isPending || no.isPending;
  const error = yes.error ?? no.error;

  return (
    <article className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
      <div>
        <p className="text-xs uppercase tracking-wide text-slate-500">
          {request.type === 'SHUL' ? 'Shul' : 'Maggid shiur'} · asked{' '}
          {new Date(request.requestedAt).toLocaleDateString('en-US', {
            timeZone: 'America/New_York',
            month: 'short',
            day: 'numeric',
          })}
        </p>
        <h2 className="text-lg font-semibold">{request.name}</h2>
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {request.address && <Row label="Address">{request.address}</Row>}
        <Row label="Contact">{request.contact ?? '—'}</Row>
        <Row label="Asked by">
          {request.requestedBy.length > 0
            ? request.requestedBy
                .map((who) => (who.name ? `${who.name} (${who.email})` : who.email))
                .join(', ')
            : 'Typed into the portal by a shul (no account)'}
        </Row>
        {request.bio && <Row label="Bio">{request.bio}</Row>}
      </dl>

      <ErrorBox message={error ? messageFor(error) : null} />

      {rejecting ? (
        <div className="space-y-2">
          <textarea
            maxLength={500}
            rows={2}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Why? (optional, goes in the email)"
            aria-label="Reason for rejecting"
            className={FIELD}
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => no.mutate()}
              className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-50"
            >
              {no.isPending ? 'Rejecting…' : 'Reject and remove'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejecting(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Back
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => yes.mutate()}
            className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {yes.isPending ? 'Approving…' : 'Approve'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRejecting(true)}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
          >
            Reject
          </button>
        </div>
      )}
    </article>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}
