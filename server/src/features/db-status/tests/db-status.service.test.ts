// DbStatusService with a fake database and a fake AWS: what the status page
// shows, and when Start starts the database or refuses.

import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { RdsInstance } from '../db-status.aws';
import { MAX_WRONG_KEYS, WRONG_KEY_WINDOW_MS } from '../db-status.constants';
import type { DbStatusQueries } from '../db-status.queries';
import { DbStatusService, type DbStatusSettings } from '../db-status.service';

const KEY = 'right-key';
const NOW = new Date('2026-12-02T15:00:00Z');

/** A fake AWS database in `state`. `started` counts Start calls; `fails` makes AWS throw. */
function fakeRds(state: string, fails: { state?: boolean; start?: boolean } = {}) {
  const rds = {
    started: 0,
    async state() {
      if (fails.state) throw new Error('AccessDenied');
      return state;
    },
    async start() {
      if (fails.start) throw new Error('InvalidDBInstanceState');
      rds.started += 1;
    },
  };
  return rds satisfies RdsInstance;
}

function serviceWith(settings: Partial<DbStatusSettings>, reachable = false) {
  const queries = { ping: async () => reachable } as unknown as DbStatusQueries;
  return new DbStatusService(queries, {
    instanceId: 'shiurfinder-db',
    rds: fakeRds('available'),
    adminKey: KEY,
    ...settings,
  });
}

/** The error code a call fails with, or null if it didn't fail. */
async function codeOf(call: Promise<unknown>): Promise<string | null> {
  try {
    await call;
    return null;
  } catch (error) {
    return ((error as HttpException).getResponse() as { code: string }).code;
  }
}

describe('database status', () => {
  it('shows an up database as reachable and available, with no Start', async () => {
    const service = serviceWith({ rds: fakeRds('available') }, true);

    expect(await service.status()).toEqual({
      reachable: true,
      instanceId: 'shiurfinder-db',
      awsState: 'available',
      problem: null,
      canStart: false,
    });
  });

  it('offers Start when AWS says stopped', async () => {
    const status = await serviceWith({ rds: fakeRds('stopped') }).status();

    expect(status).toMatchObject({ reachable: false, awsState: 'stopped', canStart: true });
  });

  it("doesn't offer Start when no admin key is set on the server", async () => {
    const status = await serviceWith({ rds: fakeRds('stopped'), adminKey: null }).status();

    expect(status.canStart).toBe(false);
  });

  it("doesn't offer Start while it's already starting", async () => {
    const status = await serviceWith({ rds: fakeRds('starting') }).status();

    expect(status).toMatchObject({ awsState: 'starting', canStart: false });
  });

  it('says NOT_RDS for a database that isn’t on AWS (local Docker)', async () => {
    const status = await serviceWith({ instanceId: null, rds: null }, true).status();

    expect(status).toMatchObject({ reachable: true, awsState: null, problem: 'NOT_RDS' });
  });

  it('says NO_KEYS without AWS keys', async () => {
    const status = await serviceWith({ rds: null }).status();

    expect(status).toMatchObject({ awsState: null, problem: 'NO_KEYS', canStart: false });
  });

  it('says AWS_FAILED, without throwing, when AWS refuses', async () => {
    const status = await serviceWith({ rds: fakeRds('stopped', { state: true }) }).status();

    expect(status).toMatchObject({ awsState: null, problem: 'AWS_FAILED', canStart: false });
  });
});

describe('starting the database', () => {
  it('starts a stopped database with the right key', async () => {
    const rds = fakeRds('stopped');

    const result = await serviceWith({ rds }).start(KEY, NOW);

    expect(rds.started).toBe(1);
    expect(result).toMatchObject({ awsState: 'starting', canStart: false });
  });

  it('refuses a wrong key and starts nothing', async () => {
    const rds = fakeRds('stopped');

    expect(await codeOf(serviceWith({ rds }).start('wrong', NOW))).toBe('WRONG_ADMIN_KEY');
    expect(rds.started).toBe(0);
  });

  it('refuses a key that only starts the same', async () => {
    const rds = fakeRds('stopped');

    expect(await codeOf(serviceWith({ rds }).start(`${KEY}x`, NOW))).toBe('WRONG_ADMIN_KEY');
    expect(rds.started).toBe(0);
  });

  it('refuses every key when the server has no admin key', async () => {
    const rds = fakeRds('stopped');

    expect(await codeOf(serviceWith({ rds, adminKey: null }).start('', NOW))).toBe('NO_ADMIN_KEY');
    expect(rds.started).toBe(0);
  });

  it.each(['available', 'starting', 'stopping'])(
    'refuses when the database is %s',
    async (state) => {
      const rds = fakeRds(state);

      expect(await codeOf(serviceWith({ rds }).start(KEY, NOW))).toBe('DB_NOT_STOPPED');
      expect(rds.started).toBe(0);
    },
  );

  it('says AWS_UNAVAILABLE when AWS can’t be asked', async () => {
    expect(await codeOf(serviceWith({ rds: null }).start(KEY, NOW))).toBe('AWS_UNAVAILABLE');
  });

  it('says AWS_UNAVAILABLE when AWS refuses to start it', async () => {
    const rds = fakeRds('stopped', { start: true });

    expect(await codeOf(serviceWith({ rds }).start(KEY, NOW))).toBe('AWS_UNAVAILABLE');
  });
});

describe('guessing the admin key', () => {
  /** A service that has already had MAX_WRONG_KEYS wrong keys at NOW. */
  async function lockedOut() {
    const rds = fakeRds('stopped');
    const service = serviceWith({ rds });
    for (let i = 0; i < MAX_WRONG_KEYS; i += 1) await codeOf(service.start('wrong', NOW));
    return { service, rds };
  }

  it('allows one fewer than the limit, then the right key still works', async () => {
    const rds = fakeRds('stopped');
    const service = serviceWith({ rds });
    for (let i = 0; i < MAX_WRONG_KEYS - 1; i += 1) await codeOf(service.start('wrong', NOW));

    await service.start(KEY, NOW);

    expect(rds.started).toBe(1);
  });

  it('locks even the right key after the limit', async () => {
    const { service, rds } = await lockedOut();

    expect(await codeOf(service.start(KEY, NOW))).toBe('TOO_MANY_REQUESTS');
    expect(rds.started).toBe(0);
  });

  it('is still locked just before the window ends', async () => {
    const { service } = await lockedOut();
    const almost = new Date(NOW.getTime() + WRONG_KEY_WINDOW_MS - 1);

    expect(await codeOf(service.start(KEY, almost))).toBe('TOO_MANY_REQUESTS');
  });

  it('unlocks once the window has passed', async () => {
    const { service, rds } = await lockedOut();
    const later = new Date(NOW.getTime() + WRONG_KEY_WINDOW_MS);

    await service.start(KEY, later);

    expect(rds.started).toBe(1);
  });
});
