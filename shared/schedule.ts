// Types for saves, follows and My Schedule (FR-11, FR-12, FR-13). Every route
// here needs an account, and only ever shows the signed-in user's own saves
// and follows (NFR-5).

import type { PublisherType, ShiurListItem } from './common';

/** "This date" or "Every week" (FR-11). A one-time (featured) shiur only has "This date". */
export type SaveScope = 'ONE_DATE' | 'EVERY_WEEK';

/** PUT /saves/:occurrenceId body */
export interface SaveRequest {
  scope: SaveScope;
}

/**
 * GET, PUT and DELETE /saves/:occurrenceId response: how this date is saved.
 * Both can be true: "every week" and, separately, "this date".
 */
export interface SaveStatus {
  thisDate: boolean;
  everyWeek: boolean;
}

/** GET, PUT and DELETE /follows/:publisherId response (FR-12). */
export interface FollowStatus {
  following: boolean;
}

/** One shul or maggid shiur the user follows, for the list on the account page (FR-12). */
export interface FollowedPublisher {
  id: string;
  name: string;
  type: PublisherType;
}

/** GET /follows response: everyone the user follows, A to Z. */
export interface FollowingResult {
  publishers: FollowedPublisher[];
}

/** One date on My Schedule: a list row, plus why it's there and what a calendar needs. */
export interface ScheduleItem extends ShiurListItem {
  /** saved "This date" */
  savedThisDate: boolean;
  /** saved "Every week" */
  savedEveryWeek: boolean;
  /** The followed shul or maggid shiur that put it here (FR-12), or null if it's only saved. */
  followedPublisher: { id: string; name: string } | null;
  /** null if the publisher didn't give one */
  lengthMinutes: number | null;
  /** WEEKLY: the days it repeats on, 0 = Sunday. Empty for a featured shiur. */
  daysOfWeek: number[];
  /** the shul's street address, for a calendar event's location */
  shulAddress: string | null;
  /** why this date was changed or cancelled, if the publisher said */
  reason: string | null;
}

/** GET /schedule response: the next `days` days, soonest first (FR-11). */
export interface MyScheduleResult {
  days: number;
  items: ScheduleItem[];
}
