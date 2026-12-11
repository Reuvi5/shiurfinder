// Fixed numbers for teams (FR-18). Change them here, not inline.

/** How long an invitation's link works. Inviting again sends a fresh one. */
export const INVITE_DAYS = 7;

/**
 * How many invitations one publisher can have waiting. Each one sends an
 * email from our address, so this stops a team being used to spam people.
 */
export const MAX_PENDING_INVITES = 20;
