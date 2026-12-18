// Asking to become a publisher through the whole server, on a real database
// (FR-17): what's saved, that nothing shows before a moderator approves it
// (NFR-4), the moderators' email, and what's turned down.

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { EmailService } from '../../../core/email/email.service';
import { TestData, testPlace } from '../../../core/testing/test-data';
import { signUp, startTestApp } from '../../../core/testing/test-app';
import { MAX_PENDING_REQUESTS } from '../publisher-requests.constants';

const prisma = new PrismaService();
const HERE = testPlace(12);
const data = new TestData(prisma, HERE);
let app: INestApplication;
let emails: EmailService;
let alice = { userId: '', cookie: '' };
let moderatorEmail = '';

const SHUL = {
  type: 'SHUL',
  name: 'Requests Shul',
  address: '1 Requests Rd',
  lat: HERE.lat,
  lng: HERE.lng,
  contact: '201-555-0100',
};

beforeAll(async () => {
  app = await startTestApp();
  emails = app.get(EmailService);
  alice = await signUp(app, data);
  const moderator = await signUp(app, data);
  const row = await prisma.user.update({
    where: { id: moderator.userId },
    data: { isModerator: true },
  });
  moderatorEmail = row.email;
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
  await app.close();
});

/** Sends a request as `cookie`; a created publisher is tracked so cleanUp removes it. */
async function ask(body: object, status: number, cookie: string | null = alice.cookie) {
  const req = request(app.getHttpServer()).post('/publisher-requests').send(body);
  const response = await (cookie ? req.set('Cookie', cookie) : req).expect(status);
  if (response.body.publisherId) data.track({ publisherId: response.body.publisherId });
  return response;
}

describe('FR-17 asking to add a shul', () => {
  it('saves it unapproved, at its address, with the asker as its admin', async () => {
    const response = await ask(SHUL, 201);

    const publisher = await prisma.publisher.findUniqueOrThrow({
      where: { id: response.body.publisherId },
      include: { teamMembers: true },
    });
    expect(publisher).toMatchObject({
      type: 'SHUL',
      name: 'Requests Shul',
      address: '1 Requests Rd',
      contact: '201-555-0100',
      approved: false,
    });
    expect(publisher.teamMembers).toEqual([
      expect.objectContaining({ userId: alice.userId, role: 'ADMIN' }),
    ]);

    const [point] = await prisma.$queryRaw<{ lat: number; lng: number }[]>`
      SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng
      FROM "Publisher" WHERE id = ${publisher.id}
    `;
    expect(point.lat).toBeCloseTo(HERE.lat, 5);
    expect(point.lng).toBeCloseTo(HERE.lng, 5);
  });

  it('emails the moderators', async () => {
    emails.sent.length = 0;
    await ask({ ...SHUL, name: 'Requests Emailed Shul' }, 201);

    expect(emails.sent).toContainEqual(
      expect.objectContaining({
        to: moderatorEmail,
        subject: 'New shul waiting for approval: Requests Emailed Shul',
      }),
    );
  });

  it("isn't on the map before a moderator approves it (NFR-4)", async () => {
    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}&radiusMiles=1`)
      .expect(200);
    expect(map.body.pins).toEqual([]);
  });

  it('shows in my publishers as waiting', async () => {
    const response = await request(app.getHttpServer())
      .get('/team/mine')
      .set('Cookie', alice.cookie)
      .expect(200);
    expect(response.body).toContainEqual(
      expect.objectContaining({ name: 'Requests Shul', approved: false, role: 'ADMIN' }),
    );
  });
});

describe('FR-17 asking as a maggid shiur', () => {
  it('saves the bio and no map point', async () => {
    const { cookie } = await signUp(app, data);
    const response = await ask(
      { type: 'MAGGID_SHIUR', name: 'Requests Rav', bio: 'Teaches Gemara', contact: 'r@x.com' },
      201,
      cookie,
    );

    const [row] = await prisma.$queryRaw<{ bio: string; hasPoint: boolean }[]>`
      SELECT bio, location IS NOT NULL AS "hasPoint" FROM "Publisher"
      WHERE id = ${response.body.publisherId}
    `;
    expect(row).toEqual({ bio: 'Teaches Gemara', hasPoint: false });
  });
});

describe('FR-17 what is turned down', () => {
  it('turns a guest away and saves nothing', async () => {
    const response = await ask({ ...SHUL, name: 'Requests Guest Shul' }, 401, null);
    expect(response.body.code).toBe('NOT_SIGNED_IN');
    expect(await prisma.publisher.count({ where: { name: 'Requests Guest Shul' } })).toBe(0);
  });

  it(`turns down a request when ${MAX_PENDING_REQUESTS} are already waiting`, async () => {
    const { cookie } = await signUp(app, data);
    for (let i = 0; i < MAX_PENDING_REQUESTS; i++) {
      await ask({ ...SHUL, name: `Requests Many ${i}` }, 201, cookie);
    }
    const response = await ask({ ...SHUL, name: 'Requests One Too Many' }, 400, cookie);
    expect(response.body.code).toBe('TOO_MANY_PENDING');
  });

  it("can't approve itself", async () => {
    const response = await ask({ ...SHUL, approved: true }, 400);
    expect(response.body.code).toBe('INVALID_REQUEST');
  });
});
