// The logic behind saves, follows and My Schedule (FR-11, FR-12).
//
// Checks what may be saved or followed, then asks schedule.queries.ts to do
// it. No SQL in this file. The user always comes from the login cookie
// (@CurrentUser), never from the request, so nobody can act as someone else.

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  FollowingResult,
  FollowStatus,
  MyScheduleResult,
  SaveScope,
  SaveStatus,
  ScheduleItem,
} from '@shiurfinder/shared';
// Same "New" and "in 20 min" rules as the map, so a shiur's badge matches everywhere.
import { BADGE_WINDOW_MINUTES, NEW_LABEL_HOURS } from '../map/map.constants';
import { SCHEDULE_DAYS } from './schedule.constants';
import { ScheduleQueries, type ScheduleRow } from './schedule.queries';

const NOT_SAVED: SaveStatus = { thisDate: false, everyWeek: false };

@Injectable()
export class ScheduleService {
  constructor(private readonly queries: ScheduleQueries) {}

  // ---------------------------------------------------------------- saves (FR-11)

  /** How the user saved this date. Missing dates just show as not saved. */
  async saveStatus(userId: string, occurrenceId: string): Promise<SaveStatus> {
    const shiurId = await this.queries.findShiurIdOf(occurrenceId);
    if (!shiurId) return NOT_SAVED;
    return this.queries.saveStatus(userId, shiurId, occurrenceId);
  }

  /**
   * Saves "this date" or "every week". Only dates the public can see: an
   * unapproved shiur gets the same "not found" as a missing one (NFR-4).
   * A one-time shiur has no "every week", so that's refused instead of
   * quietly saving something else.
   */
  async save(userId: string, occurrenceId: string, scope: SaveScope): Promise<SaveStatus> {
    const occurrence = await this.queries.findVisibleOccurrence(occurrenceId);
    if (!occurrence) {
      throw new NotFoundException({
        code: 'SHIUR_NOT_FOUND',
        message: 'That shiur could not be found.',
      });
    }
    if (scope === 'EVERY_WEEK' && occurrence.kind === 'FEATURED') {
      throw new BadRequestException({
        code: 'NOT_WEEKLY',
        message: 'This shiur happens once, so it can only be saved for its date.',
      });
    }

    await this.queries.addSave(userId, occurrence.shiurId, occurrenceId, scope);
    return this.queries.saveStatus(userId, occurrence.shiurId, occurrenceId);
  }

  /**
   * Removes one kind of save. Removing "every week" leaves a "this date"
   * save of the same date, since the user saved that on its own.
   */
  async unsave(userId: string, occurrenceId: string, scope: SaveScope): Promise<SaveStatus> {
    // Works even if the shiur was hidden since, so a user can always tidy up.
    const shiurId = await this.queries.findShiurIdOf(occurrenceId);
    if (!shiurId) return NOT_SAVED;
    await this.queries.removeSave(userId, shiurId, occurrenceId, scope);
    return this.queries.saveStatus(userId, shiurId, occurrenceId);
  }

  // ---------------------------------------------------------------- follows (FR-12)

  async followStatus(userId: string, publisherId: string): Promise<FollowStatus> {
    return { following: await this.queries.isFollowing(userId, publisherId) };
  }

  /** Only approved shuls and maggidei shiur, the same "not found" otherwise (NFR-4). */
  async follow(userId: string, publisherId: string): Promise<FollowStatus> {
    if (!(await this.queries.isApprovedPublisher(publisherId))) {
      throw new NotFoundException({
        code: 'PUBLISHER_NOT_FOUND',
        message: 'That page could not be found.',
      });
    }
    await this.queries.follow(userId, publisherId);
    return { following: true };
  }

  async unfollow(userId: string, publisherId: string): Promise<FollowStatus> {
    await this.queries.unfollow(userId, publisherId);
    return { following: false };
  }

  /** Everyone the user follows, A to Z, for the account page (FR-12). */
  async following(userId: string): Promise<FollowingResult> {
    return { publishers: await this.queries.findFollowing(userId) };
  }

  // ---------------------------------------------------------------- My Schedule (FR-11)

  /** The user's next 14 days: saved dates and followed publishers' shiurim. */
  async schedule(userId: string): Promise<MyScheduleResult> {
    const rows = await this.queries.findSchedule(userId);
    const now = Date.now();
    return { days: SCHEDULE_DAYS, items: rows.map((row) => toScheduleItem(row, now)) };
  }
}

// ---------------------------------------------------------------- row -> website shape

/**
 * The same list row the map sends (so the shared ShiurRow can show it), plus
 * why it's here and what a calendar event needs. No distance: My Schedule
 * doesn't know where the user is.
 */
export function toScheduleItem(row: ScheduleRow, now: number): ScheduleItem {
  const startsAt = new Date(row.startsAt);
  const minutesUntil = Math.round((startsAt.getTime() - now) / 60_000);
  const hoursSincePosted = (now - new Date(row.shiurCreatedAt).getTime()) / 3_600_000;

  return {
    occurrenceId: row.occurrenceId,
    shiurId: row.shiurId,
    kind: row.kind,
    title: row.title,
    startsAt: startsAt.toISOString(),
    status: row.status,
    minutesUntilStart: minutesUntil <= BADGE_WINDOW_MINUTES ? minutesUntil : null,
    topic: row.topic,
    language: row.language,
    flyerUrl: row.flyerUrl,
    shul: row.shulId && row.shulName ? { id: row.shulId, name: row.shulName } : null,
    maggidShiur:
      row.maggidShiurId && row.maggidShiurName
        ? { id: row.maggidShiurId, name: row.maggidShiurName }
        : null,
    room: row.room,
    lat: Number(row.lat ?? 0),
    lng: Number(row.lng ?? 0),
    isNew: hoursSincePosted < NEW_LABEL_HOURS,
    savedThisDate: row.savedThisDate,
    savedEveryWeek: row.savedEveryWeek,
    followedPublisher:
      row.followedId && row.followedName ? { id: row.followedId, name: row.followedName } : null,
    lengthMinutes: lengthMinutes(row, startsAt),
    daysOfWeek: row.kind === 'WEEKLY' ? row.daysOfWeek : [],
    shulAddress: row.shulAddress,
    reason: row.reason,
  };
}

/**
 * This date's own end time if it has one (a publisher may change one date),
 * otherwise the shiur's usual length. Same rule as the shiur page.
 */
function lengthMinutes(row: ScheduleRow, startsAt: Date): number | null {
  if (row.endsAt) {
    return Math.round((new Date(row.endsAt).getTime() - startsAt.getTime()) / 60_000);
  }
  return row.durationMinutes;
}
