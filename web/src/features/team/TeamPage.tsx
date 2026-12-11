// /team/123: a publisher's team (FR-18). Everyone on it sees who is on it.
// The admin (or a moderator) also sees the invitations, invites by email, and
// removes delegates. A delegate can leave.
//
// The server decides who may do what (NFR-4); this page only hides buttons
// that would be refused anyway.

import { type FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import type { Team } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { useSignInFirst } from '../../core/useSignInFirst';
import { ErrorBox, FIELD, LINK } from '../account/AuthShell';
import { cancelInvite, invite, removeMember, teamKey, useTeam } from './team.api';

const SMALL_BUTTON =
  'rounded-md border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-900';

export function TeamPage() {
  const { publisherId } = useParams({ from: '/team/$publisherId' });
  const { user } = useSignInFirst();
  const team = useTeam(user?.id, publisherId);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-6">
      <div>
        <Link to="/account" className={`text-sm ${LINK}`}>
          ← Back to my account
        </Link>
        <h1 className="mt-3 text-2xl font-semibold">
          {team.data ? `${team.data.publisher.name}: team` : 'Team'}
        </h1>
        {team.data && !team.data.publisher.approved && (
          <p className="text-sm text-amber-700 dark:text-amber-400">
            Waiting for a moderator. Nothing posted shows on the map until it's approved.
          </p>
        )}
      </div>

      {(!user || team.isLoading) && <p className="text-slate-500">Loading…</p>}
      <ErrorBox message={team.error ? messageFor(team.error) : null} />
      {team.data && user && <TeamDetails team={team.data} myId={user.id} />}
    </main>
  );
}

function TeamDetails({ team, myId }: { team: Team; myId: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const publisherId = team.publisher.id;
  const refresh = () => queryClient.invalidateQueries({ queryKey: teamKey(myId, publisherId) });

  const remove = useMutation({
    mutationFn: (userId: string) => removeMember(publisherId, userId),
    onSuccess: (_result, userId) => {
      if (userId === myId) {
        // Left the team: this page is no longer theirs to see.
        void queryClient.invalidateQueries();
        void navigate({ to: '/account' });
      } else {
        void refresh();
      }
    },
  });
  const cancel = useMutation({
    mutationFn: (inviteId: string) => cancelInvite(publisherId, inviteId),
    onSuccess: refresh,
  });

  return (
    <>
      <section className="space-y-3">
        <h2 className="font-semibold">People</h2>
        <ErrorBox message={remove.error ? messageFor(remove.error) : null} />
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {team.members.map((member) => {
            const isMe = member.userId === myId;
            const canRemove = member.role === 'DELEGATE' && (team.canManage || isMe);
            return (
              <li key={member.userId} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {member.name ?? member.email}
                    {isMe && <span className="text-slate-500"> (you)</span>}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {member.email} · {member.role === 'ADMIN' ? 'Admin' : 'Delegate'}
                  </p>
                </div>
                {canRemove && (
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => {
                      const question = isMe
                        ? `Leave ${team.publisher.name}'s team? You won't be able to post for it.`
                        : `Remove ${member.name ?? member.email} from the team?`;
                      if (window.confirm(question)) remove.mutate(member.userId);
                    }}
                    className={SMALL_BUTTON}
                  >
                    {isMe ? 'Leave' : 'Remove'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {team.canManage && (
        <>
          <InviteForm publisherId={publisherId} onInvited={refresh} />

          {team.invites.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-semibold">Invitations waiting</h2>
              <ErrorBox message={cancel.error ? messageFor(cancel.error) : null} />
              <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {team.invites.map((pending) => (
                  <li key={pending.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm">{pending.email}</p>
                      <p className="text-xs text-slate-500">
                        Link works until{' '}
                        {new Date(pending.expiresAt).toLocaleDateString('en-US', {
                          timeZone: 'America/New_York',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={cancel.isPending}
                      onClick={() => cancel.mutate(pending.id)}
                      className={SMALL_BUTTON}
                    >
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}

/** The admin's "invite by email" box. */
function InviteForm({ publisherId, onInvited }: { publisherId: string; onInvited: () => void }) {
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: (to: string) => invite(publisherId, to),
    onSuccess: (_result, to) => {
      setSentTo(to);
      setEmail('');
      onInvited();
    },
  });

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSentTo(null);
    send.mutate(email.trim());
  }

  return (
    <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
      <div>
        <h2 className="font-semibold">Invite someone</h2>
        <p className="text-sm text-slate-500">
          A gabbai, talmid or volunteer. They get an email with a link, and can post for this team
          once they join.
        </p>
      </div>
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="their@email.com"
          aria-label="Email to invite"
          className={FIELD}
        />
        <button
          type="submit"
          disabled={send.isPending}
          className="shrink-0 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-300"
        >
          {send.isPending ? 'Sending…' : 'Send invite'}
        </button>
      </form>
      <ErrorBox message={send.error ? messageFor(send.error) : null} />
      {sentTo && (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">
          Invitation sent to {sentTo}.
        </p>
      )}
    </section>
  );
}
