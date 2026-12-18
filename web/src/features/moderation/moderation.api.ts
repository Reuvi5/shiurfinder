// The moderator page's calls to the server (FR-23). Moderators only: anyone
// else gets 403 NO_PERMISSION.

import { useQuery } from '@tanstack/react-query';
import type { PendingPublisher } from '@shiurfinder/shared';
import { get, post } from '../../core/api';

export function fetchPending(): Promise<PendingPublisher[]> {
  return get('/moderation/requests');
}

/** Approves it: its shiurim show right away, and its admins get an email. */
export function approve(publisherId: string): Promise<void> {
  return post(`/moderation/requests/${encodeURIComponent(publisherId)}/approve`);
}

/** Removes the request; its admins get an email with the reason, if one is given. */
export function reject(publisherId: string, reason: string): Promise<void> {
  return post(`/moderation/requests/${encodeURIComponent(publisherId)}/reject`, { reason });
}

/** The waiting list. Key starts with the user's id, like every signed-in query (NFR-5). */
export function pendingKey(userId: string | undefined) {
  return [userId, 'moderation-requests'];
}

export function usePending(userId: string | undefined, enabled: boolean) {
  return useQuery({ queryKey: pendingKey(userId), queryFn: fetchPending, enabled });
}
