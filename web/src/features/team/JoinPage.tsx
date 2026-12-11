// /join?token=…: the page the invitation email links to (FR-18).
//
// Shows which team it's for. A guest is asked to sign in or make an account
// with the invited email, and comes back here after (also after clicking the
// verification link, since sign-up keeps ?redirect=). Then one button joins.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearch } from '@tanstack/react-router';
import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { AuthShell, BUTTON, ErrorBox, LINK } from '../account/AuthShell';
import { acceptInvite, fetchInvite } from './team.api';
import { joinPath } from './team.search';

export function JoinPage() {
  const { token } = useSearch({ from: '/join' });

  if (!token) {
    return (
      <AuthShell title="Join a team">
        <ErrorBox message="This link is missing its code. Open the link from the email again." />
      </AuthShell>
    );
  }
  return <Join token={token} />;
}

function Join({ token }: { token: string }) {
  const { user, isChecking } = useCurrentUser();
  const queryClient = useQueryClient();
  const info = useQuery({ queryKey: ['invite', token], queryFn: () => fetchInvite(token) });
  const join = useMutation({
    mutationFn: () => acceptInvite(token),
    // The portal and /account now list this team.
    onSuccess: () => queryClient.invalidateQueries(),
  });

  if (info.isLoading || isChecking) {
    return (
      <AuthShell title="Join a team">
        <p className="text-slate-500">Loading…</p>
      </AuthShell>
    );
  }
  if (!info.data) {
    return (
      <AuthShell title="Join a team">
        <ErrorBox message={messageFor(info.error)} />
      </AuthShell>
    );
  }

  const invite = info.data;
  const what = invite.publisherType === 'SHUL' ? 'shul' : 'maggid shiur';

  if (join.data) {
    return (
      <AuthShell title={`You're on ${join.data.publisherName}'s team`}>
        <p className="text-sm">You can post shiurim for it now.</p>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link to="/portal" className={LINK}>
            Post a shiur
          </Link>
          <Link
            to="/team/$publisherId"
            params={{ publisherId: join.data.publisherId }}
            className={LINK}
          >
            See the team
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title={`Join ${invite.publisherName}`}>
      <p className="text-sm">
        You were invited to help post shiurim for {invite.publisherName} (a {what}) on ShiurFinder.
      </p>

      {invite.expired ? (
        <ErrorBox message="This invitation has expired. Ask whoever invited you to send a new one." />
      ) : !user ? (
        <div className="space-y-3 text-sm">
          <p>
            Sign in, or make an account, with <strong>{invite.email}</strong>. You'll come back here
            to join.
          </p>
          <div className="flex gap-3">
            <Link to="/sign-in" search={{ redirect: joinPath(token) }} className={LINK}>
              Sign in
            </Link>
            <Link to="/sign-up" search={{ redirect: joinPath(token) }} className={LINK}>
              Make an account
            </Link>
          </div>
        </div>
      ) : user.email.toLowerCase() !== invite.email ? (
        <ErrorBox
          message={`This invitation is for ${invite.email}, but you're signed in as ${user.email}. Sign out and sign in with ${invite.email} to join.`}
        />
      ) : (
        <>
          <ErrorBox message={join.error ? messageFor(join.error) : null} />
          <button
            type="button"
            onClick={() => join.mutate()}
            disabled={join.isPending}
            className={BUTTON}
          >
            {join.isPending ? 'Joining…' : `Join ${invite.publisherName}`}
          </button>
        </>
      )}
    </AuthShell>
  );
}
