// ScheduleService with fake queries (FR-11, FR-12): what may be saved or
// followed, and how a database row becomes a My Schedule row. The SQL is in
// schedule.queries.db.test.ts.

import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { OccurrenceRow, ScheduleQueries, ScheduleRow } from '../schedule.queries';
import { ScheduleService, toScheduleItem } from '../schedule.service';

const NOW = new Date('2026-11-23T17:00:00Z').getTime();

function row(fields: Partial<ScheduleRow> = {}): ScheduleRow {
  return {
    occurrenceId: 'occ-1',
    shiurId: 'shiur-1',
    kind: 'WEEKLY',
    title: 'Daf Yomi',
    startsAt: new Date(NOW + 30 * 60_000),
    endsAt: null,
    durationMinutes: 45,
    daysOfWeek: [1, 3],
    status: 'ON',
    reason: null,
    topic: null,
    language: null,
    flyerUrl: null,
    shulId: 'shul-1',
    shulName: 'Beth Aaron',
    shulAddress: '950 Queen Anne Rd',
    maggidShiurId: null,
    maggidShiurName: null,
    room: null,
    lat: 40.89,
    lng: -74.02,
    shiurCreatedAt: new Date(NOW - 7 * 24 * 3_600_000),
    savedThisDate: false,
    savedEveryWeek: true,
    followedId: null,
    followedName: null,
    ...fields,
  };
}

/** A ScheduleService whose fake queries find the given rows. */
function serviceWith(found: {
  occurrence?: OccurrenceRow | null;
  publisherApproved?: boolean;
  following?: boolean;
  schedule?: ScheduleRow[];
  followingList?: { id: string; name: string; type: 'SHUL' | 'MAGGID_SHIUR' }[];
}) {
  const queries = {
    findVisibleOccurrence: vi.fn(async () => found.occurrence ?? null),
    findShiurIdOf: vi.fn(async () => found.occurrence?.shiurId ?? null),
    saveStatus: vi.fn(async () => ({ thisDate: true, everyWeek: false })),
    addSave: vi.fn(async () => undefined),
    removeSave: vi.fn(async () => undefined),
    isApprovedPublisher: vi.fn(async () => found.publisherApproved ?? false),
    isFollowing: vi.fn(async () => found.following ?? false),
    follow: vi.fn(async () => undefined),
    unfollow: vi.fn(async () => undefined),
    findSchedule: vi.fn(async () => found.schedule ?? []),
    findFollowing: vi.fn(async () => found.followingList ?? []),
  };
  return new ScheduleService(queries as unknown as ScheduleQueries);
}

const WEEKLY: OccurrenceRow = { occurrenceId: 'occ-1', shiurId: 'shiur-1', kind: 'WEEKLY' };
const FEATURED: OccurrenceRow = { occurrenceId: 'occ-2', shiurId: 'shiur-2', kind: 'FEATURED' };

// ---------------------------------------------------------------- saves

describe('FR-11 saving a shiur', () => {
  it('saves a date and returns how it is saved now', async () => {
    const status = await serviceWith({ occurrence: WEEKLY }).save('user-1', 'occ-1', 'ONE_DATE');
    expect(status).toEqual({ thisDate: true, everyWeek: false });
  });

  it('is "not found" for a missing or unapproved shiur (NFR-4)', async () => {
    const save = serviceWith({ occurrence: null }).save('user-1', 'occ-x', 'ONE_DATE');
    await expect(save).rejects.toBeInstanceOf(NotFoundException);
    await expect(save).rejects.toMatchObject({ response: { code: 'SHIUR_NOT_FOUND' } });
  });

  it('refuses "every week" for a one-time shiur', async () => {
    const save = serviceWith({ occurrence: FEATURED }).save('user-1', 'occ-2', 'EVERY_WEEK');
    await expect(save).rejects.toBeInstanceOf(BadRequestException);
    await expect(save).rejects.toMatchObject({ response: { code: 'NOT_WEEKLY' } });
  });

  it('lets a one-time shiur be saved for its date', async () => {
    const status = await serviceWith({ occurrence: FEATURED }).save('user-1', 'occ-2', 'ONE_DATE');
    expect(status.thisDate).toBe(true);
  });

  it('unsaves and returns how the date is saved after', async () => {
    const status = await serviceWith({ occurrence: WEEKLY }).unsave(
      'user-1',
      'occ-1',
      'EVERY_WEEK',
    );
    expect(status).toEqual({ thisDate: true, everyWeek: false });
  });

  it('shows a missing date as not saved, instead of an error', async () => {
    const service = serviceWith({ occurrence: null });
    expect(await service.saveStatus('user-1', 'occ-x')).toEqual({
      thisDate: false,
      everyWeek: false,
    });
    expect(await service.unsave('user-1', 'occ-x', 'EVERY_WEEK')).toEqual({
      thisDate: false,
      everyWeek: false,
    });
  });
});

// ---------------------------------------------------------------- follows

describe('FR-12 following', () => {
  it('follows an approved publisher and says "Following"', async () => {
    const status = await serviceWith({ publisherApproved: true }).follow('user-1', 'shul-1');
    expect(status).toEqual({ following: true });
  });

  it('is "not found" for a missing or unapproved publisher (NFR-4)', async () => {
    const follow = serviceWith({ publisherApproved: false }).follow('user-1', 'shul-x');
    await expect(follow).rejects.toBeInstanceOf(NotFoundException);
    await expect(follow).rejects.toMatchObject({ response: { code: 'PUBLISHER_NOT_FOUND' } });
  });

  it('unfollows, even a publisher that is gone', async () => {
    expect(await serviceWith({}).unfollow('user-1', 'shul-x')).toEqual({ following: false });
  });

  it('lists who the user follows, for the account page', async () => {
    const list = [
      { id: 'rav-1', name: 'Rabbi Cohen', type: 'MAGGID_SHIUR' as const },
      { id: 'shul-1', name: 'Beth Aaron', type: 'SHUL' as const },
    ];
    expect(await serviceWith({ followingList: list }).following('u')).toEqual({
      publishers: list,
    });
    expect(await serviceWith({}).following('u')).toEqual({ publishers: [] });
  });

  it('says whether the user is following, for the button', async () => {
    expect(await serviceWith({ following: true }).followStatus('u', 'shul-1')).toEqual({
      following: true,
    });
    expect(await serviceWith({ following: false }).followStatus('u', 'shul-1')).toEqual({
      following: false,
    });
  });
});

// ---------------------------------------------------------------- My Schedule

describe('FR-11 My Schedule', () => {
  it('covers 14 days and turns each row into a list row', async () => {
    const result = await serviceWith({
      schedule: [row(), row({ occurrenceId: 'occ-2' })],
    }).schedule('user-1');
    expect(result.days).toBe(14);
    expect(result.items.map((item) => item.occurrenceId)).toEqual(['occ-1', 'occ-2']);
  });

  it('is empty, not an error, with nothing saved or followed', async () => {
    expect(await serviceWith({}).schedule('user-1')).toEqual({ days: 14, items: [] });
  });
});

// ---------------------------------------------------------------- rows

describe('FR-11 a My Schedule row', () => {
  it('says why it is there', () => {
    const item = toScheduleItem(
      row({ savedEveryWeek: false, followedId: 'shul-1', followedName: 'Beth Aaron' }),
      NOW,
    );
    expect(item).toMatchObject({
      savedThisDate: false,
      savedEveryWeek: false,
      followedPublisher: { id: 'shul-1', name: 'Beth Aaron' },
    });
  });

  it('has no followed publisher when it is only saved', () => {
    expect(toScheduleItem(row(), NOW).followedPublisher).toBeNull();
  });

  it('shows the shul and maggid shiur only when both id and name are there', () => {
    const withRav = toScheduleItem(row({ maggidShiurId: 'rav-1', maggidShiurName: 'R. K' }), NOW);
    expect(withRav.maggidShiur).toEqual({ id: 'rav-1', name: 'R. K' });
    const noShul = toScheduleItem(row({ shulId: null, shulName: null, lat: null, lng: null }), NOW);
    expect(noShul.shul).toBeNull();
    expect(noShul.maggidShiur).toBeNull();
  });

  it('labels a shiur "New" only in its first 72 hours', () => {
    const postedHoursAgo = (hours: number) =>
      row({ shiurCreatedAt: new Date(NOW - hours * 3_600_000) });
    expect(toScheduleItem(postedHoursAgo(71), NOW).isNew).toBe(true);
    expect(toScheduleItem(postedHoursAgo(73), NOW).isNew).toBe(false);
  });

  it("uses this date's own end time over the shiur's usual length", () => {
    const startsAt = new Date(NOW + 60 * 60_000);
    const changed = row({ startsAt, endsAt: new Date(startsAt.getTime() + 90 * 60_000) });
    expect(toScheduleItem(changed, NOW).lengthMinutes).toBe(90);
    expect(toScheduleItem(row(), NOW).lengthMinutes).toBe(45);
    expect(toScheduleItem(row({ durationMinutes: null }), NOW).lengthMinutes).toBeNull();
  });

  it('has no repeat days for a one-time shiur', () => {
    expect(toScheduleItem(row({ kind: 'FEATURED', daysOfWeek: [2] }), NOW).daysOfWeek).toEqual([]);
    expect(toScheduleItem(row(), NOW).daysOfWeek).toEqual([1, 3]);
  });

  it('keeps a cancelled date and why, so the page can highlight it', () => {
    const item = toScheduleItem(row({ status: 'CANCELLED', reason: 'Rabbi is away' }), NOW);
    expect(item.status).toBe('CANCELLED');
    expect(item.reason).toBe('Rabbi is away');
  });

  it('counts minutes until the start only within 24 hours', () => {
    const at = (minutes: number) => row({ startsAt: new Date(NOW + minutes * 60_000) });
    expect(toScheduleItem(at(24 * 60), NOW).minutesUntilStart).toBe(24 * 60);
    expect(toScheduleItem(at(24 * 60 + 1), NOW).minutesUntilStart).toBeNull();
  });
});
