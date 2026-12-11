// The moderator page through the whole server, on a real database (FR-23):
// only moderators get in (NFR-4), approving puts the publisher on the map,
// rejecting removes it and what was posted for it, and the admins are emailed
// either way (FR-17, Output).

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { EmailService } from '../../../core/email/email.service';
import { nyAt, TestData, testPlace } from '../../../core/testing/test-data';
import { signUp, startTestApp } from '../../../core/testing/test-app';

const prisma = new PrismaService();
const HERE = testPlace(13);
const data = new TestData(prisma, HERE);
let app: INestApplication;
let emails: EmailService;
let admin = { userId: '', cookie: '', email: '' };
let moderator = '';

beforeAll(async () => {
  app = await startTestApp();
  emails = app.get(EmailService);
  const signedIn = await signUp(app, data);
  admin = { ...signedIn, email: await userEmail(signedIn.userId) };
  const mod = await signUp(app, data);
  await prisma.user.update({ where: { id: mod.userId }, data: { isModerator: true } });
  moderator = mod.cookie;
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
  await app.close();
});

async function userEmail(userId: string) {
  return (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).email;
}

/** An unapproved publisher with `admin` as its admin, like a request (FR-17) makes. */
async function pendingShul(name: string) {
  const shul = await data.shul({ name, approved: false });
  await prisma.teamMember.create({
    data: { userId: admin.userId, publisherId: shul.id, role: 'ADMIN' },
  });
  return shul;
}

function as(cookie: string | null, method: 'get' | 'post', path: string) {
  const req = request(app.getHttpServer())[method](path);
  return cookie ? req.set('Cookie', cookie) : req;
}

describe('FR-23 only moderators (NFR-4)', () => {
  it('turns away a guest and a signed-in user who is not a moderator, and changes nothing', async () => {
    const shul = await pendingShul('Moderation Refused Shul');

    await as(null, 'get', '/moderation/requests').expect(401);
    const list = await as(admin.cookie, 'get', '/moderation/requests').expect(403);
    expect(list.body.code).toBe('NO_PERMISSION');
    await as(admin.cookie, 'post', `/moderation/requests/${shul.id}/approve`).expect(403);
    await as(admin.cookie, 'post', `/moderation/requests/${shul.id}/reject`).send({}).expect(403);

    const row = await prisma.publisher.findUniqueOrThrow({ where: { id: shul.id } });
    expect(row.approved).toBe(false);
  });
});

describe('FR-23 the waiting list', () => {
  it('lists unapproved publishers with who asked, and no approved ones', async () => {
    const waiting = await pendingShul('Moderation Waiting Shul');
    const approved = await data.shul({ name: 'Moderation Approved Shul' });

    const response = await as(moderator, 'get', '/moderation/requests').expect(200);
    const ids = response.body.map((row: { id: string }) => row.id);
    expect(ids).toContain(waiting.id);
    expect(ids).not.toContain(approved.id);
    expect(response.body.find((row: { id: string }) => row.id === waiting.id)).toMatchObject({
      name: 'Moderation Waiting Shul',
      requestedBy: [{ email: admin.email }],
    });
  });
});

describe('FR-17 approving', () => {
  it('puts the shul and its shiurim on the map, and emails the admin', async () => {
    const shul = await pendingShul('Moderation Approve Shul');
    await data.shiur({ title: 'Moderation Daf', shulId: shul.id, dates: [nyAt(1, '20:00')] });
    emails.sent.length = 0;

    await as(moderator, 'post', `/moderation/requests/${shul.id}/approve`).expect(204);

    const map = await request(app.getHttpServer())
      .get(`/map/search?lat=${HERE.lat}&lng=${HERE.lng}&radiusMiles=1`)
      .expect(200);
    expect(map.body.pins).toContainEqual(expect.objectContaining({ publisherId: shul.id }));
    expect(map.body.weekly).toContainEqual(expect.objectContaining({ title: 'Moderation Daf' }));
    expect(emails.sent).toEqual([
      expect.objectContaining({
        to: admin.email,
        subject: 'Moderation Approve Shul is approved on ShiurFinder',
      }),
    ]);
  });

  it('is a 404 the second time, with no second email', async () => {
    const shul = await pendingShul('Moderation Twice Shul');
    await as(moderator, 'post', `/moderation/requests/${shul.id}/approve`).expect(204);
    emails.sent.length = 0;

    const again = await as(moderator, 'post', `/moderation/requests/${shul.id}/approve`).expect(
      404,
    );
    expect(again.body.code).toBe('REQUEST_NOT_FOUND');
    expect(emails.sent).toEqual([]);
  });
});

describe('FR-17 rejecting', () => {
  it('removes the request, its team and what was posted for it, and emails the reason', async () => {
    const rav = await data.maggidShiur({ name: 'Moderation Reject Rav', approved: false });
    await prisma.teamMember.create({
      data: { userId: admin.userId, publisherId: rav.id, role: 'ADMIN' },
    });
    const { shiur: own } = await data.shiur({
      title: 'Moderation Rav Alone',
      maggidShiurId: rav.id,
      dates: [nyAt(1, '20:00')],
    });
    const approvedShul = await data.shul({ name: 'Moderation Host Shul' });
    const { shiur: atShul } = await data.shiur({
      title: 'Moderation Rav At Shul',
      shulId: approvedShul.id,
      maggidShiurId: rav.id,
      dates: [nyAt(1, '21:00')],
    });
    emails.sent.length = 0;

    await as(moderator, 'post', `/moderation/requests/${rav.id}/reject`)
      .send({ reason: 'We could not reach you' })
      .expect(204);

    expect(await prisma.publisher.findUnique({ where: { id: rav.id } })).toBeNull();
    expect(await prisma.teamMember.count({ where: { publisherId: rav.id } })).toBe(0);
    // Their own shiur is gone; the shul's shiur stays, without them.
    expect(await prisma.shiur.findUnique({ where: { id: own.id } })).toBeNull();
    const kept = await prisma.shiur.findUniqueOrThrow({ where: { id: atShul.id } });
    expect(kept.maggidShiurId).toBeNull();

    expect(emails.sent).toEqual([
      expect.objectContaining({
        to: admin.email,
        subject: "Moderation Reject Rav wasn't approved on ShiurFinder",
        text: expect.stringContaining('Reason: We could not reach you'),
      }),
    ]);
  });

  it('never removes an approved publisher', async () => {
    const shul = await data.shul({ name: 'Moderation Keep Shul' });
    await as(moderator, 'post', `/moderation/requests/${shul.id}/reject`).send({}).expect(404);
    expect(await prisma.publisher.findUnique({ where: { id: shul.id } })).not.toBeNull();
  });
});
