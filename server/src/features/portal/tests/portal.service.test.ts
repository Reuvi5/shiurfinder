// PortalService with fake queries (FR-20): the form's choices, and every
// reason a new shiur is turned down, including someone else's shul (NFR-4). Saving is tested in
// portal.controller.db.test.ts, on a real database.

import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PortalQueries } from '../portal.queries';
import { PortalService } from '../portal.service';
import type { NewShiurInput } from '../portal.validation';

/** A signed-in user (the fake database decides which shuls are theirs). */
const USER = { id: 'user-1', isModerator: false };
const MODERATOR = { id: 'mod-1', isModerator: true };
const RAV = { id: 'rav-1', name: 'Rabbi Feldman', approved: true };

const NOW = new Date('2026-11-23T17:00:00Z');
const TOMORROW = new Date('2026-11-24T17:00:00Z');

/** What the fake database has. Anything not listed exists. */
interface World {
  shulExists?: boolean;
  /** the user is on shul-1's team (default true) */
  onTeam?: boolean;
  shulApproved?: boolean;
  /** maggidei shiur the user is on the team of */
  myRavs?: { id: string; name: string; approved: boolean }[];
  ravExists?: boolean;
  roomInShul?: boolean;
  topicExists?: boolean;
  starts?: Date[];
}

function serviceWith(world: World = {}) {
  const queries = {
    findShulsFor: async () =>
      world.shulExists === false
        ? []
        : [
            {
              id: 'shul-1',
              name: 'Beth Aaron',
              address: null,
              approved: world.shulApproved ?? true,
              onTeam: world.onTeam ?? true,
            },
          ],
    findMyMaggideiShiur: async () => world.myRavs ?? [],
    findOptions: async () => ({
      rooms: [
        { id: 'room-1', name: 'Main', publisherId: 'shul-1' },
        { id: 'room-2', name: 'Social Hall', publisherId: 'shul-2' },
      ],
      maggideiShiur: [],
      topics: [],
      languages: [],
      audiences: [],
    }),
    maggidShiurExists: async () => world.ravExists ?? true,
    roomBelongsTo: async () => world.roomInShul ?? true,
    topicExists: async () => world.topicExists ?? true,
    languageExists: async () => true,
    audienceExists: async () => true,
    weeklyStarts: async () => world.starts ?? [TOMORROW],
    featuredStart: async () => (world.starts ?? [TOMORROW])[0],
    create: async (_draft: unknown, starts: Date[]) => ({
      shiurId: 'shiur-1',
      occurrenceIds: starts.map((_, i) => `occ-${i}`),
    }),
  } as unknown as PortalQueries;
  return new PortalService(queries);
}

const WEEKLY: NewShiurInput = {
  kind: 'WEEKLY',
  title: 'Daf Yomi',
  shul: { id: 'shul-1' },
  startTime: '20:00',
  daysOfWeek: [1],
};

/** The error a create call fails with, and its { code, message }. */
async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(HttpException);
  return {
    error,
    body: (error as HttpException).getResponse() as { code: string; message: string },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("FR-20 the form's choices", () => {
  it('lists each shul with only its own rooms', async () => {
    const options = await serviceWith().options(USER);
    expect(options.shuls).toEqual([
      {
        id: 'shul-1',
        name: 'Beth Aaron',
        address: null,
        approved: true,
        asShul: true,
        rooms: [{ id: 'room-1', name: 'Main' }],
      },
    ]);
    expect(options.myMaggideiShiur).toEqual([]);
  });

  it('marks a shul they can only post at as their maggid shiur', async () => {
    const options = await serviceWith({ onTeam: false, myRavs: [RAV] }).options(USER);
    expect(options.shuls[0].asShul).toBe(false);
    expect(options.myMaggideiShiur).toEqual([RAV]);
  });

  it('lets a moderator post for any approved shul, not a waiting one', async () => {
    const approved = await serviceWith({ onTeam: false }).options(MODERATOR);
    expect(approved.shuls[0].asShul).toBe(true);
    const waiting = await serviceWith({ onTeam: false, shulApproved: false }).options(MODERATOR);
    expect(waiting.shuls[0].asShul).toBe(false);
  });
});

describe('FR-19 posting as a maggid shiur', () => {
  const AS_RAV = { ...WEEKLY, maggidShiur: { id: 'rav-1' } };

  it('posts at any approved shul for a maggid shiur on their team', async () => {
    const result = await serviceWith({ onTeam: false, myRavs: [RAV] }).create(AS_RAV, USER);
    expect(result.shiurId).toBe('shiur-1');
  });

  it('posts even while their maggid shiur waits for a moderator', async () => {
    const waiting = { ...RAV, approved: false };
    const result = await serviceWith({ onTeam: false, ravExists: false, myRavs: [waiting] }).create(
      AS_RAV,
      USER,
    );
    expect(result.shiurId).toBe('shiur-1');
  });

  it("refuses a maggid shiur they aren't on the team of (NFR-4)", async () => {
    const { error, body } = await failure(
      serviceWith({ onTeam: false, myRavs: [] }).create(AS_RAV, USER),
    );
    expect(error).toBeInstanceOf(NotFoundException);
    expect(body.code).toBe('SHUL_NOT_FOUND');
  });

  it('refuses a shul still waiting for a moderator', async () => {
    const { body } = await failure(
      serviceWith({ onTeam: false, shulApproved: false, myRavs: [RAV] }).create(AS_RAV, USER),
    );
    expect(body.code).toBe('SHUL_NOT_FOUND');
  });

  it("can pick one of the shul's rooms but not add one", async () => {
    const world = { onTeam: false, myRavs: [RAV] };
    await serviceWith(world).create({ ...AS_RAV, room: { id: 'room-1' } }, USER);

    const { body } = await failure(
      serviceWith(world).create({ ...AS_RAV, room: { name: 'New Room' } }, USER),
    );
    expect(body).toMatchObject({
      code: 'INVALID_REQUEST',
      message: expect.stringContaining('room'),
    });
  });
});

describe('FR-20 posting a shiur', () => {
  it('returns the first date and how many dates were made', async () => {
    const starts = [TOMORROW, new Date('2026-12-01T17:00:00Z')];
    expect(await serviceWith({ starts }).create(WEEKLY, USER)).toEqual({
      shiurId: 'shiur-1',
      firstOccurrenceId: 'occ-0',
      occurrenceCount: 2,
    });
  });

  it('turns down a date and time that already passed', async () => {
    const { error, body } = await failure(
      serviceWith({ starts: [new Date(NOW.getTime() - 60_000)] }).create(
        {
          ...WEEKLY,
          kind: 'FEATURED',
          date: '2026-11-23',
        } as NewShiurInput,
        USER,
      ),
    );
    expect(error).toBeInstanceOf(BadRequestException);
    expect(body.code).toBe('DATE_PASSED');
  });

  it('turns down a weekly shiur with no dates left', async () => {
    const { body } = await failure(serviceWith({ starts: [] }).create(WEEKLY, USER));
    expect(body.code).toBe('DATE_PASSED');
  });

  it('is "not found" for a shul that is missing or not theirs (NFR-4)', async () => {
    const notTheirs = await failure(serviceWith({ onTeam: false }).create(WEEKLY, USER));
    expect(notTheirs.body.code).toBe('SHUL_NOT_FOUND');

    const { error, body } = await failure(serviceWith({ shulExists: false }).create(WEEKLY, USER));
    expect(error).toBeInstanceOf(NotFoundException);
    expect(body.code).toBe('SHUL_NOT_FOUND');
  });

  it('turns down a picked maggid shiur that is missing or unapproved', async () => {
    const { body } = await failure(
      serviceWith({ ravExists: false }).create({ ...WEEKLY, maggidShiur: { id: 'rav-1' } }, USER),
    );
    expect(body).toMatchObject({
      code: 'INVALID_REQUEST',
      message: expect.stringContaining('maggidShiur'),
    });
  });

  it('turns down a room from another shul', async () => {
    const { body } = await failure(
      serviceWith({ roomInShul: false }).create({ ...WEEKLY, room: { id: 'room-2' } }, USER),
    );
    expect(body.message).toContain('room');
  });

  it('turns down a picked topic that is missing', async () => {
    const { body } = await failure(
      serviceWith({ topicExists: false }).create({ ...WEEKLY, topic: { id: 'topic-1' } }, USER),
    );
    expect(body.code).toBe('INVALID_REQUEST');
  });

  it('needs no checks for names typed in as new', async () => {
    const result = await serviceWith({ ravExists: false, topicExists: false }).create(
      {
        ...WEEKLY,
        maggidShiur: { name: 'Rabbi New' },
        topic: { name: 'New Topic' },
      },
      USER,
    );
    expect(result.shiurId).toBe('shiur-1');
  });
});
