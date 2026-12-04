// "Shuls and maggidei shiur I follow" on the account page (FR-12): each one
// links to its page and can be unfollowed right here. Lives in schedule/ with
// the other follow code, so the account page only adds one line for it.
// Looks like the account page's other sections (features/account/AccountPage.tsx).

import { Link } from '@tanstack/react-router';
import type { FollowedPublisher } from '@shiurfinder/shared';
import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { useChangeFollow, useFollowing } from './schedule.api';

export function FollowingSection() {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const following = useFollowing(userId);
  if (!userId) return null;

  const publishers = following.data?.publishers ?? [];
  return (
    <section className="space-y-3 border-t border-slate-200 pt-6 dark:border-slate-800">
      <div>
        <h2 className="font-semibold">Shuls and maggidei shiur I follow</h2>
        <p className="text-sm text-slate-500">Their shiurim show on My Schedule.</p>
      </div>

      {following.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {following.error && (
        <p className="text-sm text-red-600 dark:text-red-400">{messageFor(following.error)}</p>
      )}
      {following.data && publishers.length === 0 && (
        <p className="text-sm text-slate-500">
          You aren&apos;t following anyone yet. Press Follow on a shul or maggid shiur to see their
          shiurim on My Schedule.
        </p>
      )}

      {publishers.length > 0 && (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {publishers.map((publisher) => (
            <FollowedRow key={publisher.id} userId={userId} publisher={publisher} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One shul or maggid shiur: its name (a link to its page), what it is, and Unfollow. */
function FollowedRow({ userId, publisher }: { userId: string; publisher: FollowedPublisher }) {
  const unfollow = useChangeFollow(userId, publisher.id);
  const isShul = publisher.type === 'SHUL';

  return (
    <li className="flex items-center justify-between gap-3 px-3 py-2">
      <div className="min-w-0">
        <Link
          to={isShul ? '/shul/$id' : '/maggid/$id'}
          params={{ id: publisher.id }}
          className="block truncate font-medium hover:underline"
        >
          {publisher.name}
        </Link>
        <p className="text-xs text-slate-500">{isShul ? 'Shul' : 'Maggid shiur'}</p>
        {unfollow.error && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {messageFor(unfollow.error)}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={unfollow.isPending}
        onClick={() => unfollow.mutate(false)}
        className="shrink-0 rounded-md border border-slate-300 px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900"
      >
        Unfollow
      </button>
    </li>
  );
}
