// Fixed numbers for saves, follows and My Schedule. Change them here, not inline.

/** My Schedule shows the next 14 days (FR-11). */
export const SCHEDULE_DAYS = 14;

/**
 * At most this many dates on My Schedule. Following a busy shul could mean
 * hundreds in 14 days; past this the page would be too long to use anyway.
 */
export const SCHEDULE_MAX_ITEMS = 300;
