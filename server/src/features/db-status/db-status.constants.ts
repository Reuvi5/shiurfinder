// The database status page's fixed numbers.

/**
 * How long to wait for the database to answer before calling it unreachable.
 * Without a limit, a stopped database makes the status page hang too.
 */
export const PING_TIMEOUT_MS = 3_000;

/** Wrong admin keys allowed in WRONG_KEY_WINDOW_MS before Start is locked. */
export const MAX_WRONG_KEYS = 5;

/** 15 minutes. Stops someone guessing DB_ADMIN_KEY over and over. */
export const WRONG_KEY_WINDOW_MS = 15 * 60_000;
