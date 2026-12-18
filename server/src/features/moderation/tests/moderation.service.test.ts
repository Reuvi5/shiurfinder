// ModerationService with a fake database (FR-23, FR-17 Output): only
// moderators get in, and approving or rejecting emails the publisher's
// admins. The SQL and the whole request are in moderation.controller.db.test.ts.

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { EmailService } from '../../../core/email/email.service';
import type { AnsweredRow, ModerationQueries, PendingRow } from '../moderation.queries';
import { ModerationService } from '../moderation.service';

const MODERATOR = { id: 'mod-1', isModerator: true };
const USER = { id: 'user-1', isModerator: false };

const ANSWERED: AnsweredRow = {
  name: 'Beth Aaron',
  type: 'SHUL',
  adminEmails: ['gabbai@example.com'],
};

const PENDING: PendingRow = {
  id: 'pub-1',
  type: 'SHUL',
  name: 'Beth Aaron',
  address: '950 Queen Anne Rd',
  contact: '201-555-0100',
  bio: null,
  createdAt: new Date('2026-12-01T15:00:00Z'),
  admins: [{ name: 'Dovid', email: 'gabbai@example.com' }],
};

/** A fake database where the request exists unless `answered` is null. */
function serviceWith(answered: AnsweredRow | null = ANSWERED) {
  const calls: string[] = [];
  const queries = {
    findPending: async () => [PENDING],
    approve: async (id: string) => {
      calls.push(`approve ${id}`);
      return answered;
    },
    reject: async (id: string) => {
      calls.push(`reject ${id}`);
      return answered;
    },
  } as unknown as ModerationQueries;
  const emails = new EmailService(null);
  return { service: new ModerationService(queries, emails), emails, calls };
}

async function codeOf(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  return {
    error,
    code: (error as ForbiddenException).getResponse() as { code: string },
  };
}

describe('FR-23 only moderators', () => {
  it('refuses a user who is not a moderator, and changes nothing (NFR-4)', async () => {
    const { service, emails, calls } = serviceWith();

    for (const attempt of [
      service.pending(USER),
      service.approve(USER, 'pub-1'),
      service.reject(USER, 'pub-1', {}),
    ]) {
      const { error, code } = await codeOf(attempt);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect(code).toMatchObject({ code: 'NO_PERMISSION' });
    }
    expect(calls).toEqual([]);
    expect(emails.sent).toEqual([]);
  });
});

describe('FR-23 the waiting list', () => {
  it('lists each request with who asked, its time in ISO', async () => {
    const { service } = serviceWith();

    expect(await service.pending(MODERATOR)).toEqual([
      {
        id: 'pub-1',
        type: 'SHUL',
        name: 'Beth Aaron',
        address: '950 Queen Anne Rd',
        contact: '201-555-0100',
        bio: null,
        requestedAt: '2026-12-01T15:00:00.000Z',
        requestedBy: [{ name: 'Dovid', email: 'gabbai@example.com' }],
      },
    ]);
  });
});

describe('FR-17 approving', () => {
  it('approves it and emails each admin a link to the portal', async () => {
    const { service, emails, calls } = serviceWith({
      ...ANSWERED,
      adminEmails: ['a@example.com', 'b@example.com'],
    });

    await service.approve(MODERATOR, 'pub-1');

    expect(calls).toEqual(['approve pub-1']);
    expect(emails.sent.map((m) => m.to)).toEqual(['a@example.com', 'b@example.com']);
    expect(emails.sent[0].subject).toBe('Beth Aaron is approved on ShiurFinder');
    expect(emails.sent[0].text).toContain('as a shul');
    expect(emails.sent[0].text).toContain('/portal');
  });

  it('is a 404 with no email when it was already answered', async () => {
    const { service, emails } = serviceWith(null);

    const { error, code } = await codeOf(service.approve(MODERATOR, 'pub-1'));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(code).toMatchObject({ code: 'REQUEST_NOT_FOUND' });
    expect(emails.sent).toEqual([]);
  });

  it('approves one with no admin (a typed-in maggid shiur) without emailing anyone', async () => {
    const { service, emails } = serviceWith({ ...ANSWERED, type: 'MAGGID_SHIUR', adminEmails: [] });
    await service.approve(MODERATOR, 'pub-1');
    expect(emails.sent).toEqual([]);
  });
});

describe('FR-17 rejecting', () => {
  it('removes it and emails the reason, with a link to ask again', async () => {
    const { service, emails, calls } = serviceWith({ ...ANSWERED, type: 'MAGGID_SHIUR' });

    await service.reject(MODERATOR, 'pub-1', { reason: "We couldn't reach you" });

    expect(calls).toEqual(['reject pub-1']);
    expect(emails.sent).toHaveLength(1);
    expect(emails.sent[0].subject).toBe("Beth Aaron wasn't approved on ShiurFinder");
    expect(emails.sent[0].text).toContain('as a maggid shiur');
    expect(emails.sent[0].text).toContain("Reason: We couldn't reach you");
    expect(emails.sent[0].text).toContain('/become-publisher');
  });

  it('leaves out the reason line when none was given', async () => {
    const { service, emails } = serviceWith();
    await service.reject(MODERATOR, 'pub-1', {});
    expect(emails.sent[0].text).not.toContain('Reason:');
  });

  it('is a 404 with no email when it was already answered', async () => {
    const { service, emails } = serviceWith(null);
    const { error } = await codeOf(service.reject(MODERATOR, 'pub-1', {}));
    expect(error).toBeInstanceOf(NotFoundException);
    expect(emails.sent).toEqual([]);
  });
});
