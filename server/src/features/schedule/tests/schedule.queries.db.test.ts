// Saves, follows and My Schedule's SQL on a real database (FR-11, FR-12):
// which dates My Schedule lists, and what it must never show: other people's
// saves (NFR-5) or unapproved publishers (NFR-4).

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { minutesFromNow, nyAt, TestData, testPlace } from '../../../core/testing/test-data';
import { ScheduleQueries } from '../schedule.queries';

const prisma = new PrismaService();
const queries = new ScheduleQueries(prisma);
const data = new TestData(prisma, testPlace(10));

let ids: Record<string, string> = {};

beforeAll(async () => {
  const shul = await data.shul({ name: 'Schedule Shul' });
  const followedShul = await data.shul({ name: 'Schedule Followed Shul' });
  const hiddenShul = await data.shul({ name: 'Schedule Hidden Shul', approved: false });
  const rav = await data.maggidShiur({ name: 'Rabbi Schedule' });
  const user = await data.user();
  const otherUser = await data.user();

  const weekly = await data.shiur({
    title: 'Saved Every Week',
    shulId: shul.id,
    dates: [minutesFromNow(-60), nyAt(1, '20:00'), nyAt(8, '20:00'), nyAt(15, '20:00')],
  });
  const oneDate = await data.shiur({
    title: 'Saved One Date',
    shulId: shul.id,
    dates: [nyAt(2, '20:00'), nyAt(9, '20:00')],
  });
  const cancelled = await data.shiur({
    title: 'Saved Cancelled',
    shulId: shul.id,
    dates: [{ startsAt: nyAt(3, '20:00'), status: 'CANCELLED' }],
  });
  const atFollowedShul = await data.shiur({
    title: 'At Followed Shul',
    shulId: followedShul.id,
    maggidShiurId: rav.id,
    dates: [nyAt(4, '20:00')],
  });
  const ravAlone = await data.shiur({
    title: 'Followed Rav Alone',
    maggidShiurId: rav.id,
    dates: [nyAt(5, '20:00')],
  });
  const lastDay = await data.shiur({
    title: 'Followed Last Day',
    shulId: followedShul.id,
    dates: [nyAt(13, '20:00')],
  });
  const hidden = await data.shiur({
    title: 'At Hidden Shul',
    shulId: hiddenShul.id,
    maggidShiurId: rav.id,
    dates: [nyAt(1, '19:00')],
  });
  const othersSave = await data.shiur({
    title: 'Saved By Someone Else',
    shulId: shul.id,
    dates: [nyAt(6, '20:00')],
  });

  // TestData can't set a reason, so it's written here.
  await prisma.occurrence.update({
    where: { id: cancelled.occurrenceIds[0] },
    data: { reason: 'Rabbi is away' },
  });

  await queries.addSave(user.id, weekly.shiur.id, weekly.occurrenceIds[1], 'EVERY_WEEK');
  await queries.addSave(user.id, oneDate.shiur.id, oneDate.occurrenceIds[0], 'ONE_DATE');
  await queries.addSave(user.id, cancelled.shiur.id, cancelled.occurrenceIds[0], 'ONE_DATE');
  await queries.addSave(user.id, hidden.shiur.id, hidden.occurrenceIds[0], 'EVERY_WEEK');
  await queries.addSave(otherUser.id, othersSave.shiur.id, othersSave.occurrenceIds[0], 'ONE_DATE');
  await queries.follow(user.id, followedShul.id);
  await queries.follow(user.id, rav.id);

  ids = {
    user: user.id,
    otherUser: otherUser.id,
    shul: shul.id,
    followedShul: followedShul.id,
    hiddenShul: hiddenShul.id,
    rav: rav.id,
    weeklyShiur: weekly.shiur.id,
    weeklyPast: weekly.occurrenceIds[0],
    weekly1: weekly.occurrenceIds[1],
    weekly8: weekly.occurrenceIds[2],
    weekly15: weekly.occurrenceIds[3],
    oneDate2: oneDate.occurrenceIds[0],
    oneDate9: oneDate.occurrenceIds[1],
    cancelled: cancelled.occurrenceIds[0],
    atFollowedShul: atFollowedShul.occurrenceIds[0],
    ravAlone: ravAlone.occurrenceIds[0],
    lastDay: lastDay.occurrenceIds[0],
    hidden: hidden.occurrenceIds[0],
    hiddenShiur: hidden.shiur.id,
    othersSave: othersSave.occurrenceIds[0],
  };
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
});

async function scheduleIds(userId: string): Promise<string[]> {
  return (await queries.findSchedule(userId)).map((row) => row.occurrenceId);
}

// ---------------------------------------------------------------- My Schedule

describe('FR-11 My Schedule lists', () => {
  it('saved and followed dates in the next 14 days, soonest first', async () => {
    expect(await scheduleIds(ids.user)).toEqual([
      ids.weekly1,
      ids.oneDate2,
      ids.cancelled,
      ids.atFollowedShul,
      ids.ravAlone,
      ids.weekly8,
      ids.lastDay,
    ]);
  });

  it('every date of an "every week" save, but nothing past or after 14 days', async () => {
    const found = await scheduleIds(ids.user);
    expect(found).toContain(ids.weekly8);
    expect(found).not.toContain(ids.weeklyPast);
    expect(found).not.toContain(ids.weekly15);
  });

  it('only the one date of a "this date" save', async () => {
    const found = await scheduleIds(ids.user);
    expect(found).toContain(ids.oneDate2);
    expect(found).not.toContain(ids.oneDate9);
  });

  it('a cancelled date, marked cancelled and with why, so it can be highlighted', async () => {
    const rows = await queries.findSchedule(ids.user);
    const cancelled = rows.find((row) => row.occurrenceId === ids.cancelled);
    expect(cancelled?.status).toBe('CANCELLED');
    expect(cancelled?.reason).toBe('Rabbi is away');
    // A date the publisher said nothing about has no reason.
    expect(rows.find((row) => row.occurrenceId === ids.weekly1)?.reason).toBeNull();
  });

  it('why each date is there', async () => {
    const rows = await queries.findSchedule(ids.user);
    const of = (id: string) => rows.find((row) => row.occurrenceId === id);
    expect(of(ids.weekly1)).toMatchObject({ savedEveryWeek: true, savedThisDate: false });
    expect(of(ids.oneDate2)).toMatchObject({ savedEveryWeek: false, savedThisDate: true });
    expect(of(ids.weekly1)?.followedId).toBeNull();
  });
});

describe('FR-12 My Schedule includes followed publishers', () => {
  it("a followed maggid shiur's shiurim, even with no shul", async () => {
    const rows = await queries.findSchedule(ids.user);
    expect(rows.find((row) => row.occurrenceId === ids.ravAlone)?.followedName).toBe(
      'Rabbi Schedule',
    );
  });

  it('names the shul when following both the shul and the maggid shiur', async () => {
    const rows = await queries.findSchedule(ids.user);
    expect(rows.find((row) => row.occurrenceId === ids.atFollowedShul)?.followedId).toBe(
      ids.followedShul,
    );
  });

  it("drops a publisher's shiurim after unfollowing", async () => {
    const user = await data.user();
    await queries.follow(user.id, ids.followedShul);
    expect(await scheduleIds(user.id)).toContain(ids.lastDay);
    await queries.unfollow(user.id, ids.followedShul);
    expect(await scheduleIds(user.id)).toEqual([]);
  });
});

describe('FR-11 My Schedule never shows', () => {
  it("someone else's saves (NFR-5)", async () => {
    expect(await scheduleIds(ids.user)).not.toContain(ids.othersSave);
    expect(await scheduleIds(ids.otherUser)).toEqual([ids.othersSave]);
  });

  it('a shiur at an unapproved shul, even saved or by a followed maggid shiur (NFR-4)', async () => {
    expect(await scheduleIds(ids.user)).not.toContain(ids.hidden);
  });

  it('anything for a user with no saves or follows', async () => {
    expect(await scheduleIds((await data.user()).id)).toEqual([]);
  });
});

// ---------------------------------------------------------------- saves and follows

describe('FR-11 saving', () => {
  it('only finds dates the public can see (NFR-4)', async () => {
    expect(await queries.findVisibleOccurrence(ids.oneDate2)).toMatchObject({ kind: 'WEEKLY' });
    expect(await queries.findVisibleOccurrence(ids.hidden)).toBeNull();
    expect(await queries.findVisibleOccurrence('no-such-id')).toBeNull();
  });

  it('saving twice keeps one save, for both kinds', async () => {
    const user = await data.user();
    for (let i = 0; i < 2; i++) {
      await queries.addSave(user.id, ids.weeklyShiur, ids.weekly1, 'EVERY_WEEK');
      await queries.addSave(user.id, ids.weeklyShiur, ids.weekly1, 'ONE_DATE');
    }
    expect(await prisma.savedShiur.count({ where: { userId: user.id } })).toBe(2);
  });

  it('removing "every week" keeps a "this date" save of the same date', async () => {
    const user = await data.user();
    await queries.addSave(user.id, ids.weeklyShiur, ids.weekly1, 'EVERY_WEEK');
    await queries.addSave(user.id, ids.weeklyShiur, ids.weekly1, 'ONE_DATE');
    await queries.removeSave(user.id, ids.weeklyShiur, ids.weekly1, 'EVERY_WEEK');
    expect(await queries.saveStatus(user.id, ids.weeklyShiur, ids.weekly1)).toEqual({
      thisDate: true,
      everyWeek: false,
    });
    expect(await scheduleIds(user.id)).toEqual([ids.weekly1]);
  });

  it('"every week" shows as saved on any date of the shiur', async () => {
    expect(await queries.saveStatus(ids.user, ids.weeklyShiur, ids.weekly8)).toEqual({
      thisDate: false,
      everyWeek: true,
    });
  });
});

describe('FR-12 following', () => {
  it('following twice keeps one follow', async () => {
    const user = await data.user();
    await queries.follow(user.id, ids.shul);
    await queries.follow(user.id, ids.shul);
    expect(await prisma.follow.count({ where: { userId: user.id } })).toBe(1);
    expect(await queries.isFollowing(user.id, ids.shul)).toBe(true);
  });

  it('lists who the user follows, A to Z, and only theirs (NFR-5)', async () => {
    const user = await data.user();
    const someoneElse = await data.user();
    await queries.follow(user.id, ids.shul); // "Schedule Shul"
    await queries.follow(user.id, ids.rav); // "Rabbi Schedule"
    await queries.follow(someoneElse.id, ids.followedShul);

    const following = await queries.findFollowing(user.id);
    expect(following.map((publisher) => publisher.id)).toEqual([ids.rav, ids.shul]);
    expect(following[0].type).toBe('MAGGID_SHIUR');
    expect(following[1].type).toBe('SHUL');
  });

  it('leaves out a followed publisher that is no longer approved (NFR-4)', async () => {
    const user = await data.user();
    // Written straight in: queries.follow() isn't where approval is checked.
    await queries.follow(user.id, ids.hiddenShul);
    await queries.follow(user.id, ids.shul);
    const following = await queries.findFollowing(user.id);
    expect(following.map((publisher) => publisher.id)).toEqual([ids.shul]);
  });

  it('is empty, not an error, for someone who follows nobody', async () => {
    const user = await data.user();
    expect(await queries.findFollowing(user.id)).toEqual([]);
  });

  it('only approved publishers can be followed (NFR-4)', async () => {
    expect(await queries.isApprovedPublisher(ids.shul)).toBe(true);
    expect(await queries.isApprovedPublisher(ids.hiddenShul)).toBe(false);
    expect(await queries.isApprovedPublisher('no-such-id')).toBe(false);
  });
});
