// Types for the moderator page (FR-23): approving or rejecting publisher
// requests. Only moderators (User.isModerator) can use it.
//
// Reviewing reports, editing any listing and suspending accounts are also
// FR-23, but not built yet.

import type { PublisherType } from './common';

/** GET /moderation/requests: one publisher waiting for a moderator. */
export interface PendingPublisher {
  id: string;
  type: PublisherType;
  name: string;
  address: string | null;
  contact: string | null;
  bio: string | null;
  requestedAt: string; // ISO 8601, UTC
  /**
   * Who asked (the team's admins). Empty for a maggid shiur a shul typed into
   * the portal: nobody gets an email about that one.
   */
  requestedBy: { name: string | null; email: string }[];
}

/** POST /moderation/requests/:id/reject body. The reason goes in the email. */
export interface Rejection {
  reason?: string;
}
