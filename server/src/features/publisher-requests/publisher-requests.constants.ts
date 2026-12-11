// Fixed numbers for publisher requests (FR-17). Change them here, not inline.

/**
 * How many requests one person can have waiting at once. Enough for a gabbai
 * who runs a few shuls, few enough that nobody floods the moderators' inbox.
 */
export const MAX_PENDING_REQUESTS = 3;
