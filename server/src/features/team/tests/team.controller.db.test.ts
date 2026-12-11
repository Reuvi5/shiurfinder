// A publisher's team through the whole server, on a real database (FR-18):
// inviting by email, joining from the link, who may see and change the team
// (NFR-4), and removing someone.

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../../../core/database/prisma.service';
import { EmailService } from '../../../core/email/email.service';
import { TestData, testPlace } from '../../../core/testing/test-data';
import { signUp, startTestApp } from '../../../core/testing/test-app';

const prisma = new PrismaService();
const data = new TestData(prisma, testPlace(14));
let app: INestApplication;
let emails: EmailService;

interface Person {
  userId: string;
  cookie: string;
  email: string;
}
let admin: Person;
let stranger: Person;
let shulId = '';

beforeAll(async () => {
  app = await startTestApp();
  emails = app.get(EmailService);
  admin = await person();
  stranger = await person();
  const shul = await data.shul({ name: 'Team Shul' });
  shulId = shul.id;
  await prisma.teamMember.create({
    data: { userId: admin.userId, publisherId: shulId, role: 'ADMIN' },
  });
});

afterAll(async () => {
  await data.cleanUp();
  await prisma.$disconnect();
  await app.close();
});

/** A new signed-in user, with their email. */
async function person(): Promise<Person> {
  const { userId, cookie } = await signUp(app, data);
  const { email } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return { userId, cookie, email };
}

function as(who: Person | null, method: 'get' | 'post' | 'delete', path: string) {
  const req = request(app.getHttpServer())[method](path);
  return who ? req.set('Cookie', who.cookie) : req;
}

/** Invites `email` as the admin and returns the token from the email's link. */
async function invite(email: string): Promise<string> {
  emails.sent.length = 0;
  await as(admin, 'post', `/team/${shulId}/invites`).send({ email }).expect(204);
  const sent = emails.sent.find((m) => m.to === email.toLowerCase());
  const token = /\/join\?token=([\w-]+)/.exec(sent?.text ?? '')?.[1];
  if (!token) throw new Error('no invitation email');
  return token;
}

describe('FR-18 inviting and joining', () => {
  it('emails a link that the invited person uses to join as a delegate', async () => {
    const chaim = await person();
    const token = await invite(chaim.email.toUpperCase());

    const info = await as(null, 'get', `/team/invites/${token}`).expect(200);
    expect(info.body).toEqual({
      publisherName: 'Team Shul',
      publisherType: 'SHUL',
      email: chaim.email,
      expired: false,
    });

    const joined = await as(chaim, 'post', `/team/invites/${token}/accept`).expect(200);
    expect(joined.body).toEqual({ publisherId: shulId, publisherName: 'Team Shul' });
    const member = await prisma.teamMember.findUniqueOrThrow({
      where: { userId_publisherId: { userId: chaim.userId, publisherId: shulId } },
    });
    expect(member.role).toBe('DELEGATE');

    // Used up: the link doesn't work twice.
    await as(chaim, 'post', `/team/invites/${token}/accept`).expect(404);
  });

  it('saves only a hash of the token', async () => {
    const token = await invite('hash-check@example.com');
    const row = await prisma.teamInvite.findFirstOrThrow({
      where: { publisherId: shulId, email: 'hash-check@example.com' },
    });
    expect(row.tokenHash).not.toBe(token);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('refuses a different account, and lets the right one in after', async () => {
    const dovid = await person();
    const token = await invite(dovid.email);

    const wrong = await as(stranger, 'post', `/team/invites/${token}/accept`).expect(403);
    expect(wrong.body.code).toBe('INVITE_WRONG_EMAIL');
    expect(
      await prisma.teamMember.count({ where: { userId: stranger.userId, publisherId: shulId } }),
    ).toBe(0);

    await as(dovid, 'post', `/team/invites/${token}/accept`).expect(200);
  });

  it('refuses an expired link', async () => {
    const late = await person();
    const token = await invite(late.email);
    await prisma.teamInvite.updateMany({
      where: { publisherId: shulId, email: late.email },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    expect((await as(null, 'get', `/team/invites/${token}`).expect(200)).body.expired).toBe(true);
    const response = await as(late, 'post', `/team/invites/${token}/accept`).expect(400);
    expect(response.body.code).toBe('INVITE_EXPIRED');
  });

  it('inviting again replaces the old link', async () => {
    const first = await invite('twice@example.com');
    const second = await invite('twice@example.com');

    await as(null, 'get', `/team/invites/${first}`).expect(404);
    await as(null, 'get', `/team/invites/${second}`).expect(200);
    expect(
      await prisma.teamInvite.count({ where: { publisherId: shulId, email: 'twice@example.com' } }),
    ).toBe(1);
  });

  it('turns down someone already on the team', async () => {
    const response = await as(admin, 'post', `/team/${shulId}/invites`)
      .send({ email: admin.email })
      .expect(409);
    expect(response.body.code).toBe('ALREADY_ON_TEAM');
  });

  it('cancelling stops the link working', async () => {
    const token = await invite('cancel-me@example.com');
    const row = await prisma.teamInvite.findFirstOrThrow({
      where: { publisherId: shulId, email: 'cancel-me@example.com' },
    });

    await as(admin, 'delete', `/team/${shulId}/invites/${row.id}`).expect(204);
    await as(null, 'get', `/team/invites/${token}`).expect(404);
  });
});

describe('FR-18 who may see and change the team (NFR-4)', () => {
  let delegate: Person;

  beforeAll(async () => {
    delegate = await person();
    await prisma.teamMember.create({ data: { userId: delegate.userId, publisherId: shulId } });
  });

  it('turns a guest away everywhere but the invitation link', async () => {
    await as(null, 'get', '/team/mine').expect(401);
    await as(null, 'get', `/team/${shulId}`).expect(401);
    await as(null, 'post', `/team/${shulId}/invites`).send({ email: 'x@example.com' }).expect(401);
  });

  it('shows a stranger the same 404 as a missing team', async () => {
    const theirs = await as(stranger, 'get', `/team/${shulId}`).expect(404);
    const missing = await as(stranger, 'get', '/team/no-such-id').expect(404);
    expect(theirs.body).toEqual(missing.body);
  });

  it('shows the admin everyone and the invitations; a delegate the people only', async () => {
    const forAdmin = await as(admin, 'get', `/team/${shulId}`).expect(200);
    expect(forAdmin.body.canManage).toBe(true);
    expect(forAdmin.body.members[0]).toMatchObject({ userId: admin.userId, role: 'ADMIN' });
    expect(forAdmin.body.invites.length).toBeGreaterThan(0);

    const forDelegate = await as(delegate, 'get', `/team/${shulId}`).expect(200);
    expect(forDelegate.body.canManage).toBe(false);
    expect(forDelegate.body.invites).toEqual([]);
  });

  it("doesn't let a delegate invite or remove anyone, and sends nothing", async () => {
    emails.sent.length = 0;
    await as(delegate, 'post', `/team/${shulId}/invites`)
      .send({ email: 'sneaky@example.com' })
      .expect(403);
    await as(delegate, 'delete', `/team/${shulId}/members/${admin.userId}`).expect(403);
    expect(emails.sent).toEqual([]);
  });

  it('never removes the admin, even when they ask', async () => {
    const response = await as(admin, 'delete', `/team/${shulId}/members/${admin.userId}`).expect(
      400,
    );
    expect(response.body.code).toBe('CANT_REMOVE_ADMIN');
  });

  it('lets the admin remove a delegate, who then loses access', async () => {
    await as(admin, 'delete', `/team/${shulId}/members/${delegate.userId}`).expect(204);
    await as(delegate, 'get', `/team/${shulId}`).expect(404);
  });
});

describe('FR-18 leaving and my publishers', () => {
  it('lets a delegate leave, and lists only the teams someone is on', async () => {
    const leaver = await person();
    await prisma.teamMember.create({ data: { userId: leaver.userId, publisherId: shulId } });

    const mine = await as(leaver, 'get', '/team/mine').expect(200);
    expect(mine.body).toEqual([
      { id: shulId, name: 'Team Shul', type: 'SHUL', approved: true, role: 'DELEGATE' },
    ]);

    await as(leaver, 'delete', `/team/${shulId}/members/${leaver.userId}`).expect(204);
    expect((await as(leaver, 'get', '/team/mine').expect(200)).body).toEqual([]);
  });
});
