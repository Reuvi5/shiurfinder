// PublisherRequestsService with a fake database (FR-17): saving a request,
// the limit on waiting requests, and the moderators' email. The SQL and the
// whole request are tested in publisher-requests.controller.db.test.ts.

import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { EmailService } from '../../../core/email/email.service';
import { MAX_PENDING_REQUESTS } from '../publisher-requests.constants';
import type { PublisherRequestsQueries } from '../publisher-requests.queries';
import { PublisherRequestsService } from '../publisher-requests.service';
import type { PublisherRequestInput } from '../publisher-requests.validation';

const SHUL: PublisherRequestInput = {
  type: 'SHUL',
  name: 'Beth Aaron',
  address: '950 Queen Anne Rd, Teaneck, NJ',
  lat: 40.89,
  lng: -74.01,
  contact: '201-555-0100',
};

function serviceWith(world: { pending?: number; moderators?: string[] } = {}) {
  const created: { userId: string; request: PublisherRequestInput }[] = [];
  const queries = {
    countPending: async () => world.pending ?? 0,
    create: async (userId: string, request: PublisherRequestInput) => {
      created.push({ userId, request });
      return 'pub-1';
    },
    findUser: async () => ({ name: 'Dovid', email: 'dovid@example.com' }),
    moderatorEmails: async () => world.moderators ?? ['mod1@example.com', 'mod2@example.com'],
  } as unknown as PublisherRequestsQueries;
  const emails = new EmailService(null);
  return { service: new PublisherRequestsService(queries, emails), created, emails };
}

describe('FR-17 asking to become a publisher', () => {
  it('saves the request for this user and returns its id', async () => {
    const { service, created } = serviceWith();

    expect(await service.request('user-1', SHUL)).toEqual({ publisherId: 'pub-1' });
    expect(created).toEqual([{ userId: 'user-1', request: SHUL }]);
  });

  it('emails every moderator, with who asked and the contact to check', async () => {
    const { service, emails } = serviceWith();

    await service.request('user-1', SHUL);

    expect(emails.sent.map((m) => m.to)).toEqual(['mod1@example.com', 'mod2@example.com']);
    expect(emails.sent[0].subject).toBe('New shul waiting for approval: Beth Aaron');
    expect(emails.sent[0].text).toContain('Dovid (dovid@example.com)');
    expect(emails.sent[0].text).toContain('201-555-0100');
    expect(emails.sent[0].text).toContain('/moderator');
  });

  it('says "maggid shiur" for a maggid shiur', async () => {
    const { service, emails } = serviceWith({ moderators: ['mod@example.com'] });

    await service.request('user-1', {
      type: 'MAGGID_SHIUR',
      name: 'Rabbi Cohen',
      contact: 'rc@example.com',
    });

    expect(emails.sent[0].subject).toBe('New maggid shiur waiting for approval: Rabbi Cohen');
  });

  it('still saves with no moderators to tell', async () => {
    const { service, created, emails } = serviceWith({ moderators: [] });

    await service.request('user-1', SHUL);

    expect(created).toHaveLength(1);
    expect(emails.sent).toEqual([]);
  });

  it(`takes a request with ${MAX_PENDING_REQUESTS - 1} waiting, not with ${MAX_PENDING_REQUESTS}`, async () => {
    const under = serviceWith({ pending: MAX_PENDING_REQUESTS - 1 });
    await under.service.request('user-1', SHUL);
    expect(under.created).toHaveLength(1);

    const full = serviceWith({ pending: MAX_PENDING_REQUESTS });
    const error = await full.service.request('user-1', SHUL).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      code: 'TOO_MANY_PENDING',
    });
    expect(full.created).toEqual([]);
    expect(full.emails.sent).toEqual([]);
  });
});
