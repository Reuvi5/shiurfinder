// The Follow button for a shul or maggid shiur (FR-12): on the shul's card on
// the map, and at the top of shul and maggid shiur pages. Following puts all
// their shiurim on My Schedule, labeled "Following <name>".
//
// A guest is sent to sign in and comes back to the same page (FR-1).

import { messageFor } from '../../core/api';
import { useCurrentUser } from '../../core/auth';
import { useChangeFollow, useFollowStatus } from './schedule.api';
import { SignInLink } from './SignInLink';

const SIZES = {
  small: 'rounded-md border px-2.5 py-1.5 text-xs font-medium',
  normal: 'rounded-md border px-3 py-1.5 text-sm font-medium',
};
const OFF =
  'border-slate-300 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-900';
const ON =
  'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200';

export function FollowButton({
  publisherId,
  size = 'normal',
}: {
  publisherId: string;
  /** small on the map's shul card, normal on a page */
  size?: keyof typeof SIZES;
}) {
  const { user, isChecking } = useCurrentUser();
  const userId = user?.id ?? null;
  const status = useFollowStatus(userId, publisherId);
  const change = useChangeFollow(userId, publisherId);
  const shape = `${SIZES[size]} disabled:opacity-50`;

  if (isChecking) {
    return (
      <button type="button" disabled className={`${shape} ${OFF}`}>
        Follow
      </button>
    );
  }
  if (!user) {
    return (
      <SignInLink className={`${shape} ${OFF}`} title="Sign in to follow">
        Follow
      </SignInLink>
    );
  }

  const following = status.data?.following === true;
  return (
    <>
      <button
        type="button"
        disabled={status.isLoading || change.isPending}
        aria-pressed={following}
        onClick={() => change.mutate(!following)}
        title={following ? 'Click to unfollow' : undefined}
        className={`${shape} ${following ? ON : OFF}`}
      >
        {following ? '✓ Following' : 'Follow'}
      </button>
      {change.error && (
        <span role="alert" className="self-center text-xs text-red-600 dark:text-red-400">
          {messageFor(change.error)}
        </span>
      )}
    </>
  );
}
