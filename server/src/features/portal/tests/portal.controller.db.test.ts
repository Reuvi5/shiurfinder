// Posting a shiur through the whole server, on a real database (FR-20): the
// dates it makes in New York time, that it shows up on the map right away,
// new names typed into the form, and what is turned down, including a guest
// and someone not on the shul's team (NFR-4).

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { milesEast, nyAt, TestData, testPlace } from '../../../core/testing/test-data';
import { signUp, startTestApp } from '../../../core/testing/test-app';
import { PortalQueries } from '../portal.queries';

const prisma = new PrismaService();
const queries = new PortalQueries(prisma);
const HERE = testPlace(7);
const data = new TestData(prisma, HERE);
let app: INestApplication;
let ids: Record<string, string> = {};
/** Login cookies: on Portal Shul's team, on nobody's team, and a moderator. */
let member = '';
let stranger = '';
let moderator = '';
/** On the team of Portal Team Rav (a maggid shiur), and no shul. */
let ravTeam = '';

beforeAll(async () => {
  app = await startTestApp();
  const shul = await data.shul({ name: 'Portal Shul' });
  const pendingShul = await data.shul({ name: 'Portal Pending Shul', approved: false });
  const otherShul = await data.shul({ name: 'Portal Other Shul', at: milesEast(HERE, 30) });
  const hiddenShul = await data.shul({ name: 'Portal Hidden Shul', approved: false });
  const noPointShul = await data.shul({ name: 'Portal No Point Shul', at: null });
  const hiddenRav = await data.maggidShiur({ name: 'Portal Hidden Rav', approved: false });
  const room = await data.room(shul.id, 'Portal Room');
  const otherRoom = await data.room(otherShul.id, 'Portal Other Room');
  const topic = await data.topic('Portal Gemara');

  const signedIn = await signUp(app, data);
  member = signedIn.cookie;
  // Also on the team of a shul with no map point, to show it stays out.
  for (const publisherId of [shul.id, pendingShul.id, noPointShul.id]) {
    await prisma.teamMember.create({ data: { userId: signedIn.userId, publisherId } });
  }
  ({ cookie: stranger } = await signUp(app, data));
  const rav = await data.maggidShiur({ name: 'Portal Team Rav' });
  const ravMember = await signUp(app, data);
  await prisma.teamMember.create({
    data: { userId: ravMember.userId, publisherId: rav.id, role: 'ADMIN' },
  });
  ravTeam = ravMember.cookie;
  const mod = await signUp(app, data);
  await prisma.user.update({ where: { id: mod.userId }, data: { isModerator: true } });
  moderator = mod.cookie;

  ids = {
    shul: shul.id,
    pendingShul: pendingShul.id,
    rav: rav.id,
    otherShul: otherShul.id,
    hiddenShul: hiddenShul.id,
    noPointShul: noPointShul.id,
    hiddenRav: hiddenRav.id,
    room: room.id,
    otherRoom: otherRoom.id,
    topic: topic.id,
  };
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
  await app.close();
});

/**
 * Posts a shiur as `cookie` (the team member unless told otherwise) and checks
 * the status. A created one is tracked so cleanUp removes it.
 */
async function post(body: object, status: number, cookie: string | null = member) {
  const req = request(app.getHttpServer()).post('/portal/shiurim').send(body);
  const response = await (cookie ? req.set('Cookie', cookie) : req).expect(status);
  if (response.body.shiurId) data.track({ shiurId: response.body.shiurId });
  return response;
}

/** The New York weekday (0 = Sunday) and time of day of a moment. */
function nyWeekdayAndTime(at: Date) {
  const weekday = at.toLocaleDateString('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
  });
  const time = at.toLocaleTimeString('en-GB', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
  });
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday), time };
}

const TOMORROW_NY_DAY = nyWeekdayAndTime(nyAt(1, '12:00')).day;

describe('FR-20 posting a weekly shiur', () => {
  it('makes 8 weeks of dates on its day, at its New York time', async () => {
    const response = await post(
      {
        kind: 'WEEKLY',
        title: 'Portal Weekly',
        shul: { id: ids.shul },
        room: { id: ids.room },
        startTime: '20:00',
        daysOfWeek: [TOMORROW_NY_DAY],
      },
      201,
    );
    expect(response.body.occurrenceCount).toBe(8);

    const dates = await prisma.occurrence.findMany({
      where: { shiurId: response.body.shiurId },
      orderBy: { startsAt: 'asc' },
    });
    expect(dates[0].id).toBe(response.body.firstOccurrenceId);
    for (const date of dates) {
      expect(nyWeekdayAndTime(date.startsAt)).toEqual({ day: TOMORROW_NY_DAY, time: '20:00' });
      // No length given: an hour.
      expect(date.endsAt!.getTime() - date.startsAt.getTime()).toBe(60 * 60_000);
    }
  });

  it('shows up on the map right away', async () => {
    const response = await post(
      {
        kind: 'WEEKLY',
        title: 'Portal On The Map',
        shul: { id: ids.shul },
        startTime: '19:00',
        daysOfWeek: [TOMORROW_NY_DAY],
      },
      201,
    );

    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}`)
      .expect(200);
    expect(map.body.weekly).toContainEqual(
      expect.objectContaining({ occurrenceId: response.body.firstOccurrenceId }),
    );
  });
});

describe('FR-20 posting a featured shiur', () => {
  it('makes one date at its New York time, with its length', async () => {
    const date = nyAt(3, '12:00').toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    const response = await post(
      {
        kind: 'FEATURED',
        title: 'Portal Featured',
        shul: { id: ids.shul },
        startTime: '19:30',
        date,
        durationMinutes: 90,
      },
      201,
    );

    const [occurrence] = await prisma.occurrence.findMany({
      where: { shiurId: response.body.shiurId },
    });
    expect(response.body.occurrenceCount).toBe(1);
    expect(occurrence.startsAt.toISOString()).toBe(nyAt(3, '19:30').toISOString());
    expect(occurrence.endsAt!.getTime() - occurrence.startsAt.getTime()).toBe(90 * 60_000);
  });

  it('turns down a date that already passed', async () => {
    const yesterday = nyAt(-1, '12:00').toLocaleDateString('en-CA', {
      timeZone: 'America/New_York',
    });
    const response = await post(
      {
        kind: 'FEATURED',
        title: 'Portal Too Late',
        shul: { id: ids.shul },
        startTime: '19:30',
        date: yesterday,
      },
      400,
    );
    expect(response.body.code).toBe('DATE_PASSED');
  });
});

describe('FR-20 typing in new names', () => {
  it('adds a typed-in maggid shiur unapproved: the shiur shows, their name waits (NFR-4)', async () => {
    const response = await post(
      {
        kind: 'WEEKLY',
        title: 'Portal Typed Rav Shiur',
        shul: { id: ids.shul },
        maggidShiur: { name: 'Portal Typed Rav' },
        room: { name: 'Typed Room' },
        startTime: '21:00',
        daysOfWeek: [TOMORROW_NY_DAY],
      },
      201,
    );
    const shiur = await prisma.shiur.findUniqueOrThrow({
      where: { id: response.body.shiurId },
      include: { maggidShiur: true, room: true },
    });
    data.track({ publisherId: shiur.maggidShiurId! });
    expect(shiur.maggidShiur).toMatchObject({ name: 'Portal Typed Rav', approved: false });
    expect(shiur.room?.name).toBe('Typed Room');

    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}`)
      .expect(200);
    const row = map.body.weekly.find(
      (item: { occurrenceId: string }) => item.occurrenceId === response.body.firstOccurrenceId,
    );
    expect(row).toMatchObject({ title: 'Portal Typed Rav Shiur', maggidShiur: null });
  });

  it('uses an existing topic when the typed name matches, ignoring capitals', async () => {
    const response = await post(
      {
        kind: 'WEEKLY',
        title: 'Portal Typed Topic',
        shul: { id: ids.shul },
        topic: { name: 'portal GEMARA' },
        startTime: '20:00',
        daysOfWeek: [TOMORROW_NY_DAY],
      },
      201,
    );
    const shiur = await prisma.shiur.findUniqueOrThrow({ where: { id: response.body.shiurId } });
    expect(shiur.topicId).toBe(ids.topic);
  });
});

describe('FR-20 who may post (NFR-4)', () => {
  const weekly = { kind: 'WEEKLY', title: 'Portal Who', startTime: '20:00', daysOfWeek: [1] };

  it('turns a guest away', async () => {
    const response = await post({ ...weekly, shul: { id: ids.shul } }, 401, null);
    expect(response.body.code).toBe('NOT_SIGNED_IN');
  });

  it("turns away someone not on the shul's team, the same as a missing shul, and saves nothing", async () => {
    const before = await prisma.shiur.count({ where: { shulId: ids.shul } });
    const notTheirs = await post({ ...weekly, shul: { id: ids.shul } }, 404, stranger);
    const missing = await post({ ...weekly, shul: { id: 'no-such-id' } }, 404, stranger);
    expect(notTheirs.body).toEqual(missing.body);
    expect(await prisma.shiur.count({ where: { shulId: ids.shul } })).toBe(before);
  });

  it('lets a moderator post at any approved shul', async () => {
    await post(
      { ...weekly, title: 'Portal By Moderator', shul: { id: ids.otherShul } },
      201,
      moderator,
    );
  });

  it("doesn't let a moderator post at a shul still waiting for approval", async () => {
    await post({ ...weekly, shul: { id: ids.pendingShul } }, 404, moderator);
  });

  it('lets the team post at its shul while it waits, hidden from the map till approved', async () => {
    const response = await post(
      {
        ...weekly,
        title: 'Portal Pending Shiur',
        shul: { id: ids.pendingShul },
        daysOfWeek: [TOMORROW_NY_DAY],
      },
      201,
    );
    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}`)
      .expect(200);
    const titles = map.body.weekly.map((item: { title: string }) => item.title);
    expect(titles).not.toContain('Portal Pending Shiur');
    expect(response.body.occurrenceCount).toBe(8);
  });
});

describe('FR-19 posting as a maggid shiur', () => {
  const weekly = { kind: 'WEEKLY', startTime: '18:00', daysOfWeek: [TOMORROW_NY_DAY] };

  it('posts at any approved shul: one pin, with the maggid shiur named', async () => {
    const response = await post(
      {
        ...weekly,
        title: 'Portal Rav Posted',
        shul: { id: ids.shul },
        maggidShiur: { id: ids.rav },
      },
      201,
      ravTeam,
    );

    const shiur = await prisma.shiur.findUniqueOrThrow({ where: { id: response.body.shiurId } });
    expect(shiur).toMatchObject({ shulId: ids.shul, maggidShiurId: ids.rav });
    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}`)
      .expect(200);
    expect(map.body.weekly).toContainEqual(
      expect.objectContaining({
        title: 'Portal Rav Posted',
        maggidShiur: { id: ids.rav, name: 'Portal Team Rav' },
      }),
    );
  });

  it("can't post for the shul itself, or as a maggid shiur they aren't on (NFR-4)", async () => {
    await post({ ...weekly, title: 'Portal Rav No', shul: { id: ids.shul } }, 404, ravTeam);
    await post(
      {
        ...weekly,
        title: 'Portal Not Theirs',
        shul: { id: ids.shul },
        maggidShiur: { id: ids.rav },
      },
      404,
      stranger,
    );
  });

  it("can't post at a shul still waiting for approval, or add a room to someone's shul", async () => {
    const asRav = { ...weekly, title: 'Portal Rav No', maggidShiur: { id: ids.rav } };
    await post({ ...asRav, shul: { id: ids.pendingShul } }, 404, ravTeam);
    const room = await post(
      { ...asRav, shul: { id: ids.shul }, room: { name: 'Rav Room' } },
      400,
      ravTeam,
    );
    expect(room.body.code).toBe('INVALID_REQUEST');
  });

  it('is offered every approved shul and their own maggid shiur', async () => {
    const response = await request(app.getHttpServer())
      .get('/portal/options')
      .set('Cookie', ravTeam)
      .expect(200);
    expect(response.body.myMaggideiShiur).toEqual([
      { id: ids.rav, name: 'Portal Team Rav', approved: true },
    ]);
    const shul = response.body.shuls.find((s: { id: string }) => s.id === ids.shul);
    expect(shul).toMatchObject({ approved: true, asShul: false });
    const offered = response.body.shuls.map((s: { id: string }) => s.id);
    expect(offered).not.toContain(ids.pendingShul);
  });
});

describe('FR-20 what is turned down', () => {
  const weekly = { kind: 'WEEKLY', title: 'Portal Rejected', startTime: '20:00', daysOfWeek: [1] };

  it('turns down a new shul typed in: those come through "Become a publisher" (FR-17)', async () => {
    const at = milesEast(HERE, 60);
    const shul = { name: 'Portal Typed Shul', address: '1 Main St', lat: at.lat, lng: at.lng };
    const response = await post({ ...weekly, shul }, 400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });

  it("is a 404 for someone else's unapproved shul, the same as a missing one (NFR-4)", async () => {
    const hidden = await post({ ...weekly, shul: { id: ids.hiddenShul } }, 404);
    const missing = await post({ ...weekly, shul: { id: 'no-such-id' } }, 404);
    expect(hidden.body).toEqual(missing.body);
  });

  it('is a 404 for a shul with no map point, which would never show on the map', async () => {
    await post({ ...weekly, shul: { id: ids.noPointShul } }, 404);
  });

  it('turns down an unapproved maggid shiur and a room from another shul', async () => {
    await post({ ...weekly, shul: { id: ids.shul }, maggidShiur: { id: ids.hiddenRav } }, 400);
    await post({ ...weekly, shul: { id: ids.shul }, room: { id: ids.otherRoom } }, 400);
  });

  it('turns down a form with no title', async () => {
    const response = await post({ ...weekly, title: '', shul: { id: ids.shul } }, 400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });
});

describe('FR-20 GET /portal/options', () => {
  function options(cookie: string | null) {
    const req = request(app.getHttpServer()).get('/portal/options');
    return cookie ? req.set('Cookie', cookie) : req;
  }
  const idsOf = (shuls: { id: string }[]) => shuls.map((shul) => shul.id);

  it('offers only my own shuls with a map point, waiting ones marked, each with its rooms', async () => {
    const response = await options(member).expect(200);
    expect(idsOf(response.body.shuls).sort()).toEqual([ids.shul, ids.pendingShul].sort());

    const shul = response.body.shuls.find((s: { id: string }) => s.id === ids.shul);
    expect(shul).toMatchObject({ approved: true, asShul: true });
    // Only its own rooms: Portal Other Room is in another shul.
    expect(shul.rooms).toContainEqual({ id: ids.room, name: 'Portal Room' });
    expect(shul.rooms).not.toContainEqual(expect.objectContaining({ id: ids.otherRoom }));
    const pending = response.body.shuls.find((s: { id: string }) => s.id === ids.pendingShul);
    expect(pending.approved).toBe(false);
  });

  it('offers someone on no team nothing, and a moderator every approved shul', async () => {
    expect((await options(stranger).expect(200)).body.shuls).toEqual([]);

    const forModerator = idsOf((await options(moderator).expect(200)).body.shuls);
    expect(forModerator).toContain(ids.shul);
    expect(forModerator).toContain(ids.otherShul);
    expect(forModerator).not.toContain(ids.pendingShul);
  });

  it('turns a guest away', async () => {
    await options(null).expect(401);
  });

  it('never offers an unapproved maggid shiur (NFR-4)', async () => {
    const response = await options(member).expect(200);
    const ravIds = response.body.maggideiShiur.map((rav: { id: string }) => rav.id);
    expect(ravIds).not.toContain(ids.hiddenRav);
  });
});

describe('FR-20 start times across the clock change', () => {
  it('keeps a featured shiur at its New York time on the day the clocks go back', async () => {
    expect((await queries.featuredStart('2026-11-01', '05:00')).toISOString()).toBe(
      '2026-11-01T10:00:00.000Z',
    );
    expect((await queries.featuredStart('2026-11-01', '20:00')).toISOString()).toBe(
      '2026-11-02T01:00:00.000Z',
    );
  });

  it('keeps it at its New York time in summer', async () => {
    expect((await queries.featuredStart('2026-07-01', '10:00')).toISOString()).toBe(
      '2026-07-01T14:00:00.000Z',
    );
  });
});
