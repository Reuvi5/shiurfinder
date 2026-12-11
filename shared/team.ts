// Types for a publisher's team (FR-18): who can post for a shul or maggid
// shiur, inviting people by email, and joining from the invitation's link.
//
// The admin is whoever asked to become the publisher (FR-17). Delegates
// (a gabbai, a talmid) are invited by the admin and can post for it.

import type { PublisherType } from './common';

export type TeamRole = 'ADMIN' | 'DELEGATE';

/** GET /team/mine: one publisher the signed-in user is on the team of. */
export interface MyPublisher {
  id: string;
  name: string;
  type: PublisherType;
  /** false until a moderator approves it; its shiurim stay hidden till then (NFR-4) */
  approved: boolean;
  role: TeamRole;
}

/** One person on the team. */
export interface TeamMemberInfo {
  userId: string;
  name: string | null;
  email: string;
  role: TeamRole;
}

/** An invitation not accepted yet. */
export interface PendingInvite {
  id: string;
  email: string;
  expiresAt: string; // ISO 8601, UTC
}

/** GET /team/:publisherId response, and what inviting or removing returns. */
export interface Team {
  publisher: { id: string; name: string; type: PublisherType; approved: boolean };
  /** what the signed-in user may do: an ADMIN (or a moderator) invites and removes */
  canManage: boolean;
  /** admins first, then A to Z */
  members: TeamMemberInfo[];
  /** newest first. Empty for someone who can't manage the team. */
  invites: PendingInvite[];
}

/** POST /team/:publisherId/invites body. */
export interface NewInvite {
  email: string;
}

/** GET /team/invites/:token: what the /join page shows before accepting. */
export interface InviteInfo {
  publisherName: string;
  publisherType: PublisherType;
  /** only an account with this email can accept */
  email: string;
  expired: boolean;
}

/** POST /team/invites/:token/accept response. */
export interface JoinedTeam {
  publisherId: string;
  publisherName: string;
}
