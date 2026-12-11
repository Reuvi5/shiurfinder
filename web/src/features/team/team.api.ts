// A publisher's team's calls to the server (FR-18), and the hooks its pages
// use. Every call needs an account except fetchInvite, which the /join page
// shows to someone who may not have one yet.
//
// Query keys start with the user's id, so after signing out and in as someone
// else, nothing from the last person shows (NFR-5).

import { useQuery } from '@tanstack/react-query';
import type { InviteInfo, JoinedTeam, MyPublisher, Team } from '@shiurfinder/shared';
import { del, get, post } from '../../core/api';

// ------------- calls

/** The publishers I'm on the team of, A to Z. */
export function fetchMyPublishers(): Promise<MyPublisher[]> {
  return get('/team/mine');
}

export function fetchTeam(publisherId: string): Promise<Team> {
  return get(`/team/${encodeURIComponent(publisherId)}`);
}

/** Emails an invitation. Inviting the same email again sends a new link. */
export function invite(publisherId: string, email: string): Promise<void> {
  return post(`/team/${encodeURIComponent(publisherId)}/invites`, { email });
}

export function cancelInvite(publisherId: string, inviteId: string): Promise<void> {
  return del(`/team/${encodeURIComponent(publisherId)}/invites/${encodeURIComponent(inviteId)}`);
}

/** Removes a delegate, or (with your own id) leaves the team. */
export function removeMember(publisherId: string, userId: string): Promise<void> {
  return del(`/team/${encodeURIComponent(publisherId)}/members/${encodeURIComponent(userId)}`);
}

/** What an invitation is for. No sign-in needed. */
export function fetchInvite(token: string): Promise<InviteInfo> {
  return get(`/team/invites/${encodeURIComponent(token)}`);
}

export function acceptInvite(token: string): Promise<JoinedTeam> {
  return post(`/team/invites/${encodeURIComponent(token)}/accept`);
}

// ------------- hooks

/** My publishers, once someone is signed in. */
export function useMyPublishers(userId: string | undefined) {
  return useQuery({
    queryKey: [userId, 'my-publishers'],
    queryFn: fetchMyPublishers,
    enabled: userId !== undefined,
  });
}

/** The query key for one team, so a change can refresh it. */
export function teamKey(userId: string | undefined, publisherId: string) {
  return [userId, 'team', publisherId];
}

export function useTeam(userId: string | undefined, publisherId: string) {
  return useQuery({
    queryKey: teamKey(userId, publisherId),
    queryFn: () => fetchTeam(publisherId),
    enabled: userId !== undefined,
  });
}
