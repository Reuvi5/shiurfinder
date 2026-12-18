// Types for the publisher portal (FR-20): posting a new shiur.
//
// Who can post (NFR-4): a shul's team (FR-18) for that shul, and a maggid
// shiur's team for that maggid shiur at any approved shul (FR-19: the one
// shiur shows on both pages, as one pin). A new shul comes through "Become a
// publisher" (FR-17, shared/publisher-requests.ts), not this form. A maggid
// shiur, room, topic or language typed in that isn't in a list is added; a
// new maggid shiur waits for a moderator before their name shows.

import type { ShiurKind } from './common';

/** One choice in a dropdown. */
export interface PortalChoice {
  id: string;
  name: string;
}

/** GET /portal/options response: everything the form's dropdowns offer. */
export interface PortalOptions {
  /**
   * The shuls the user can post at, each with a map point so a new shiur
   * shows up on the map: the ones they're on the team of, and every approved
   * one for a moderator or someone on a maggid shiur's team.
   */
  shuls: (PortalChoice & {
    address: string | null;
    /** false while a moderator hasn't approved it: its shiurim stay hidden till then */
    approved: boolean;
    /** true when they can post for the shul itself (on its team, or a moderator) */
    asShul: boolean;
    rooms: PortalChoice[];
  })[];
  /** The maggidei shiur the user is on the team of: they can post as them, at any approved shul. */
  myMaggideiShiur: (PortalChoice & { approved: boolean })[];
  maggideiShiur: PortalChoice[];
  topics: PortalChoice[];
  languages: PortalChoice[];
  audiences: PortalChoice[];
}

/**
 * A dropdown you can also type in: pick an existing one by id, or type a
 * name that isn't in the list, and the server adds it.
 */
export type PickOrNew = { id: string } | { name: string };

/** What every new shiur has, weekly or featured. */
interface NewShiurBase {
  kind: ShiurKind;
  title: string;
  description?: string;
  /** one of the shuls from GET /portal/options */
  shul: { id: string };
  /** posting as a maggid shiur: their own id here (one of myMaggideiShiur) */
  maggidShiur?: PickOrNew;
  /** an existing room must be the shul's own; a new name adds it to the shul */
  room?: PickOrNew;
  topic?: PickOrNew;
  language?: PickOrNew;
  audienceId?: string;
  /** New York time, 24-hour "HH:mm", e.g. "20:00" */
  startTime: string;
  durationMinutes?: number;
}

/** POST /portal/shiurim body. */
export type NewShiur =
  | (NewShiurBase & { kind: 'WEEKLY'; /** 0 = Sunday */ daysOfWeek: number[] })
  | (NewShiurBase & { kind: 'FEATURED'; /** New York date, "YYYY-MM-DD" */ date: string });

/** POST /portal/shiurim response. */
export interface NewShiurResult {
  shiurId: string;
  /** the soonest date, for the "Open the shiur page" link */
  firstOccurrenceId: string;
  /** how many dates were created (a weekly shiur gets 8 weeks of them) */
  occurrenceCount: number;
}
