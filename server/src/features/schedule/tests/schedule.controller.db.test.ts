// Saves, follows and My Schedule through the whole server, signed in with a
// real login cookie (FR-11, FR-12): guests are refused (FR-1), and each user
// only ever sees and changes their own (NFR-5).

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { nyAt, TestData, testPlace } from '../../../core/testing/test-data';
import { signUp, startTestApp } from '../../../core/testing/test-app';

const prisma = new PrismaService();
const data = new TestData(prisma, testPlace(11));
let app: INestApplication;
let ids: Record<string, string> = {};

beforeAll(async () => {
  app = await startTestApp();
  const shul = await data.shul({ name: 'API Schedule Shul' });
  const hiddenShul = await data.shul({ name: 'API Schedule Hidden Shul', approved: false });
  const weekly = await data.shiur({
    title: 'API Schedule Weekly',
    shulId: shul.id,
    dates: [nyAt(1, '20:00'), nyAt(8, '20:00')],
  });
  const featured = await data.shiur({
    title: 'API Schedule Featured',
    kind: 'FEATURED',
    shulId: shul.id,
    dates: [nyAt(2, '20:00')],
  });
  const hidden = await data.shiur({
    title: 'API Schedule Hidden',
    shulId: hiddenShul.id,
    dates: [nyAt(1, '20:00')],
  });
  ids = {
    shul: shul.id,
    hiddenShul: hiddenShul.id,
    weekly1: weekly.occurrenceIds[0],
    weekly8: weekly.occurrenceIds[1],
    featured: featured.occurrenceIds[0],
    hidden: hidden.occurrenceIds[0],
  };
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
  await app.close();
});

const server = () => request(app.getHttpServer());

/** My Schedule's occurrence ids, as `cookie`'s user. */
async function scheduleOf(cookie: string): Promise<string[]> {
  const response = await server().get('/schedule').set('Cookie', cookie).expect(200);
  return response.body.items.map((item: { occurrenceId: string }) => item.occurrenceId);
}

describe('FR-1 saves, follows and My Schedule need an account', () => {
  it.each([
    ['get', '/schedule'],
    ['get', '/saves/x'],
    ['put', '/saves/x'],
    ['delete', '/saves/x?scope=ONE_DATE'],
    ['get', '/follows'],
    ['get', '/follows/x'],
    ['put', '/follows/x'],
    ['delete', '/follows/x'],
  ] as const)('%s %s refuses a guest with 401 NOT_SIGNED_IN', async (method, path) => {
    const response = await server()[method](path).send({ scope: 'ONE_DATE' }).expect(401);
    expect(response.body.code).toBe('NOT_SIGNED_IN');
  });
});

describe('FR-11 saving to My Schedule', () => {
  it('saves every week, shows it on My Schedule, then removes it', async () => {
    const { cookie } = await signUp(app, data);
    const saved = await server()
      .put(`/saves/${ids.weekly1}`)
      .set('Cookie', cookie)
      .send({ scope: 'EVERY_WEEK' })
      .expect(200);
    expect(saved.body).toEqual({ thisDate: false, everyWeek: true });

    const response = await server().get('/schedule').set('Cookie', cookie).expect(200);
    expect(response.body.days).toBe(14);
    expect(response.body.items.map((item: { occurrenceId: string }) => item.occurrenceId)).toEqual([
      ids.weekly1,
      ids.weekly8,
    ]);

    const removed = await server()
      .delete(`/saves/${ids.weekly1}?scope=EVERY_WEEK`)
      .set('Cookie', cookie)
      .expect(200);
    expect(removed.body).toEqual({ thisDate: false, everyWeek: false });
    expect(await scheduleOf(cookie)).toEqual([]);
  });

  it('"every week" shows as saved on the next date too', async () => {
    const { cookie } = await signUp(app, data);
    await server()
      .put(`/saves/${ids.weekly1}`)
      .set('Cookie', cookie)
      .send({ scope: 'EVERY_WEEK' })
      .expect(200);
    const status = await server().get(`/saves/${ids.weekly8}`).set('Cookie', cookie).expect(200);
    expect(status.body).toEqual({ thisDate: false, everyWeek: true });
  });

  it('refuses "every week" for a one-time shiur, but saves its date', async () => {
    const { cookie } = await signUp(app, data);
    const refused = await server()
      .put(`/saves/${ids.featured}`)
      .set('Cookie', cookie)
      .send({ scope: 'EVERY_WEEK' })
      .expect(400);
    expect(refused.body.code).toBe('NOT_WEEKLY');
    await server()
      .put(`/saves/${ids.featured}`)
      .set('Cookie', cookie)
      .send({ scope: 'ONE_DATE' })
      .expect(200);
    expect(await scheduleOf(cookie)).toEqual([ids.featured]);
  });

  it('refuses a bad or missing scope with 400', async () => {
    const { cookie } = await signUp(app, data);
    await server()
      .put(`/saves/${ids.weekly1}`)
      .set('Cookie', cookie)
      .send({ scope: 'SOMETIMES' })
      .expect(400);
    await server().delete(`/saves/${ids.weekly1}`).set('Cookie', cookie).expect(400);
  });

  it('is a 404 for an unapproved shiur, the same as a missing one (NFR-4)', async () => {
    const { cookie } = await signUp(app, data);
    const save = (id: string) =>
      server().put(`/saves/${id}`).set('Cookie', cookie).send({ scope: 'ONE_DATE' }).expect(404);
    const hidden = await save(ids.hidden);
    const missing = await save('no-such-id');
    expect(hidden.body).toEqual(missing.body);
    expect(hidden.body.code).toBe('SHIUR_NOT_FOUND');
  });

  it("one user's saves never show for another (NFR-5)", async () => {
    const first = await signUp(app, data);
    const second = await signUp(app, data);
    await server()
      .put(`/saves/${ids.weekly1}`)
      .set('Cookie', first.cookie)
      .send({ scope: 'ONE_DATE' })
      .expect(200);
    expect(await scheduleOf(second.cookie)).toEqual([]);
    const status = await server()
      .get(`/saves/${ids.weekly1}`)
      .set('Cookie', second.cookie)
      .expect(200);
    expect(status.body).toEqual({ thisDate: false, everyWeek: false });
  });
});

describe('FR-12 following', () => {
  it('follows and unfollows; the button state comes back each time', async () => {
    const { cookie } = await signUp(app, data);
    const status = () => server().get(`/follows/${ids.shul}`).set('Cookie', cookie).expect(200);

    expect((await status()).body).toEqual({ following: false });
    const followed = await server().put(`/follows/${ids.shul}`).set('Cookie', cookie).expect(200);
    expect(followed.body).toEqual({ following: true });
    expect((await status()).body).toEqual({ following: true });
    expect(await scheduleOf(cookie)).toEqual([ids.weekly1, ids.featured, ids.weekly8]);

    const unfollowed = await server()
      .delete(`/follows/${ids.shul}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(unfollowed.body).toEqual({ following: false });
    expect(await scheduleOf(cookie)).toEqual([]);
  });

  it('lists who the user follows, and only theirs (NFR-5)', async () => {
    const first = await signUp(app, data);
    const second = await signUp(app, data);
    await server().put(`/follows/${ids.shul}`).set('Cookie', first.cookie).expect(200);

    const mine = await server().get('/follows').set('Cookie', first.cookie).expect(200);
    expect(mine.body).toEqual({
      publishers: [{ id: ids.shul, name: expect.any(String), type: 'SHUL' }],
    });
    const theirs = await server().get('/follows').set('Cookie', second.cookie).expect(200);
    expect(theirs.body).toEqual({ publishers: [] });
  });

  it('is a 404 for an unapproved publisher, the same as a missing one (NFR-4)', async () => {
    const { cookie } = await signUp(app, data);
    const follow = (id: string) => server().put(`/follows/${id}`).set('Cookie', cookie).expect(404);
    const hidden = await follow(ids.hiddenShul);
    const missing = await follow('no-such-id');
    expect(hidden.body).toEqual(missing.body);
    expect(hidden.body.code).toBe('PUBLISHER_NOT_FOUND');
  });
});
