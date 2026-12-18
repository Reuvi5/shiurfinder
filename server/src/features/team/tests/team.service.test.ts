// TeamService with a fake database (FR-18): who may see and change a team
// (NFR-4), the invitation email and its link, and joining from it. The SQL
// and whole requests are in team.controller.db.test.ts.

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { EmailService } from '../../../core/email/email.service';
import { INVITE_DAYS, MAX_PENDING_INVITES } from '../team.constants';
import type { InviteRow, TeamQueries, TeamRow } from '../team.queries';
import { hashToken, TeamService, toTeam } from '../team.service';

const NOW = new Date('2026-12-01T15:00:00Z');
const DAY = 24 * 60 * 60_000;

const ADMIN = { id: 'admin-1', isModerator: false };
const DELEGATE = { id: 'del-1', isModerator: false };
const STRANGER = { id: 'stranger-1', isModerator: false };
const MODERATOR = { id: 'mod-1', isModerator: true };

const TEAM: TeamRow = {
  publisher: { id: 'pub-1', name: 'Beth Aaron', type: 'SHUL', approved: true },
  members: [
    { userId: 'del-1', name: 'Yaakov', email: 'yaakov@example.com', role: 'DELEGATE' },
    { userId: 'admin-1', name: 'Dovid', email: 'dovid@example.com', role: 'ADMIN' },
  ],
  invites: [
    {
      id: 'inv-old',
      email: 'old@example.com',
      expiresAt: new Date(NOW.getTime() + DAY),
      createdAt: new Date(NOW.getTime() - 2 * DAY),
    },
    {
      id: 'inv-new',
      email: 'new@example.com',
      expiresAt: new Date(NOW.getTime() + 6 * DAY),
      createdAt: new Date(NOW.getTime() - DAY),
    },
  ],
};

const TOKEN = 'the-token-from-the-email';
const INVITE: InviteRow = {
  id: 'inv-1',
  publisherId: 'pub-1',
  email: 'chaim@example.com',
  expiresAt: new Date(NOW.getTime() + DAY),
  publisher: { name: 'Beth Aaron', type: 'SHUL' },
};

interface World {
  team?: TeamRow | null;
  memberEmail?: boolean;
  invites?: number;
  invite?: InviteRow | null;
  userEmail?: string;
}

function serviceWith(world: World = {}) {
  const changes: unknown[] = [];
  const team = world.team === undefined ? TEAM : world.team;
  const queries = {
    myPublishers: async () => [],
    findTeam: async () => team,
    roleOf: async (userId: string) => team?.members.find((m) => m.userId === userId)?.role ?? null,
    findUser: async (userId: string) => ({
      name: userId === 'admin-1' ? 'Dovid' : null,
      email: world.userEmail ?? 'chaim@example.com',
    }),
    hasMemberWithEmail: async () => world.memberEmail ?? false,
    countInvites: async () => world.invites ?? 0,
    saveInvite: async (invite: unknown) => changes.push({ saveInvite: invite }),
    deleteInvite: async (publisherId: string, inviteId: string) => {
      changes.push({ deleteInvite: inviteId });
      return team?.invites.some((i) => i.id === inviteId) ?? false;
    },
    findInvite: async (tokenHash: string) =>
      tokenHash === hashToken(TOKEN) ? (world.invite === undefined ? INVITE : world.invite) : null,
    join: async (inviteId: string, publisherId: string, userId: string) =>
      changes.push({ join: { inviteId, publisherId, userId } }),
    removeMember: async (publisherId: string, userId: string) =>
      changes.push({ removeMember: userId }),
  } as unknown as TeamQueries;
  const emails = new EmailService(null);
  return { service: new TeamService(queries, emails), emails, changes };
}

/** The error a call fails with, and its code. */
async function failure(promise: Promise<unknown>) {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(HttpException);
  return { error, code: ((error as HttpException).getResponse() as { code: string }).code };
}

// ---------------------------------------------------------------- seeing the team

describe('FR-18 seeing the team', () => {
  it('shows the admin first, and the invitations newest first, to the admin', async () => {
    const team = await serviceWith().service.team(ADMIN, 'pub-1');

    expect(team.canManage).toBe(true);
    expect(team.members.map((m) => m.role)).toEqual(['ADMIN', 'DELEGATE']);
    expect(team.invites.map((i) => i.id)).toEqual(['inv-new', 'inv-old']);
  });

  it("shows a delegate the team, but not the invitations, and they can't manage it", async () => {
    const team = await serviceWith().service.team(DELEGATE, 'pub-1');
    expect(team.canManage).toBe(false);
    expect(team.members).toHaveLength(2);
    expect(team.invites).toEqual([]);
  });

  it('lets a moderator see and manage any team', async () => {
    const team = await serviceWith().service.team(MODERATOR, 'pub-1');
    expect(team.canManage).toBe(true);
  });

  it('is the same 404 for someone not on the team as for a missing one (NFR-4)', async () => {
    const stranger = await failure(serviceWith().service.team(STRANGER, 'pub-1'));
    const missing = await failure(serviceWith({ team: null }).service.team(MODERATOR, 'nope'));
    expect(stranger.error).toBeInstanceOf(NotFoundException);
    expect(stranger.code).toBe('TEAM_NOT_FOUND');
    expect(missing.code).toBe('TEAM_NOT_FOUND');
  });

  it('sorts people with no name by their email', () => {
    const team = toTeam(
      {
        ...TEAM,
        members: [
          { userId: 'b', name: null, email: 'zed@example.com', role: 'DELEGATE' },
          { userId: 'a', name: 'Avi', email: 'avi@example.com', role: 'DELEGATE' },
        ],
      },
      false,
    );
    expect(team.members.map((m) => m.userId)).toEqual(['a', 'b']);
  });
});

// ---------------------------------------------------------------- inviting

describe('FR-18 inviting', () => {
  it('saves a hashed token, good for a week, and emails the link with it', async () => {
    const { service, emails, changes } = serviceWith();

    await service.invite(ADMIN, 'pub-1', { email: 'chaim@example.com' }, NOW);

    expect(emails.sent).toHaveLength(1);
    const email = emails.sent[0];
    expect(email.to).toBe('chaim@example.com');
    expect(email.subject).toBe('Join Beth Aaron on ShiurFinder');
    expect(email.text).toContain('Dovid invited you');
    expect(email.text).toContain(`It works for ${INVITE_DAYS} days`);

    const token = /\/join\?token=([\w-]+)/.exec(email.text)?.[1];
    expect(token).toBeDefined();
    expect(changes).toEqual([
      {
        saveInvite: {
          publisherId: 'pub-1',
          email: 'chaim@example.com',
          tokenHash: hashToken(token!),
          invitedById: 'admin-1',
          expiresAt: new Date(NOW.getTime() + INVITE_DAYS * DAY),
        },
      },
    ]);
    // The token itself is never saved: only its hash.
    expect(JSON.stringify(changes)).not.toContain(token);
  });

  it('sends a different link each time', async () => {
    const { service, emails } = serviceWith();
    await service.invite(ADMIN, 'pub-1', { email: 'chaim@example.com' }, NOW);
    await service.invite(ADMIN, 'pub-1', { email: 'chaim@example.com' }, NOW);
    expect(emails.sent[0].text).not.toBe(emails.sent[1].text);
  });

  it('lets a moderator invite', async () => {
    const { service, emails } = serviceWith();
    await service.invite(MODERATOR, 'pub-1', { email: 'chaim@example.com' }, NOW);
    expect(emails.sent[0].text).toContain('Someone invited you');
  });

  it('refuses a delegate (403) and a stranger (404), and sends nothing (NFR-4)', async () => {
    const { service, emails, changes } = serviceWith();

    const delegate = await failure(service.invite(DELEGATE, 'pub-1', { email: 'x@example.com' }));
    const stranger = await failure(service.invite(STRANGER, 'pub-1', { email: 'x@example.com' }));

    expect(delegate.error).toBeInstanceOf(ForbiddenException);
    expect(delegate.code).toBe('NO_PERMISSION');
    expect(stranger.error).toBeInstanceOf(NotFoundException);
    expect(emails.sent).toEqual([]);
    expect(changes).toEqual([]);
  });

  it('turns down someone already on the team', async () => {
    const { service, emails } = serviceWith({ memberEmail: true });
    const { error, code } = await failure(
      service.invite(ADMIN, 'pub-1', { email: 'yaakov@example.com' }),
    );
    expect(error).toBeInstanceOf(ConflictException);
    expect(code).toBe('ALREADY_ON_TEAM');
    expect(emails.sent).toEqual([]);
  });

  it(`takes an invite with ${MAX_PENDING_INVITES - 1} waiting, not with ${MAX_PENDING_INVITES}`, async () => {
    const under = serviceWith({ invites: MAX_PENDING_INVITES - 1 });
    await under.service.invite(ADMIN, 'pub-1', { email: 'a@example.com' }, NOW);
    expect(under.emails.sent).toHaveLength(1);

    const full = serviceWith({ invites: MAX_PENDING_INVITES });
    const { error, code } = await failure(
      full.service.invite(ADMIN, 'pub-1', { email: 'a@example.com' }, NOW),
    );
    expect(error).toBeInstanceOf(BadRequestException);
    expect(code).toBe('TOO_MANY_INVITES');
    expect(full.emails.sent).toEqual([]);
  });
});

describe('FR-18 cancelling an invitation', () => {
  it('lets the admin cancel one', async () => {
    const { service, changes } = serviceWith();
    await service.cancelInvite(ADMIN, 'pub-1', 'inv-old');
    expect(changes).toEqual([{ deleteInvite: 'inv-old' }]);
  });

  it('is a 404 for one that is gone', async () => {
    const { code } = await failure(serviceWith().service.cancelInvite(ADMIN, 'pub-1', 'nope'));
    expect(code).toBe('INVITE_NOT_FOUND');
  });

  it('refuses a delegate (NFR-4)', async () => {
    const { service, changes } = serviceWith();
    const { code } = await failure(service.cancelInvite(DELEGATE, 'pub-1', 'inv-old'));
    expect(code).toBe('NO_PERMISSION');
    expect(changes).toEqual([]);
  });
});

// ---------------------------------------------------------------- removing

describe('FR-18 removing someone', () => {
  it('lets the admin and a moderator remove a delegate', async () => {
    for (const who of [ADMIN, MODERATOR]) {
      const { service, changes } = serviceWith();
      await service.removeMember(who, 'pub-1', 'del-1');
      expect(changes).toEqual([{ removeMember: 'del-1' }]);
    }
  });

  it('lets a delegate leave', async () => {
    const { service, changes } = serviceWith();
    await service.removeMember(DELEGATE, 'pub-1', 'del-1');
    expect(changes).toEqual([{ removeMember: 'del-1' }]);
  });

  it("doesn't let a delegate remove anyone else (NFR-4)", async () => {
    const { service, changes } = serviceWith();
    const { error } = await failure(service.removeMember(DELEGATE, 'pub-1', 'admin-1'));
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(changes).toEqual([]);
  });

  it('never removes the admin, not even by themselves', async () => {
    const { service, changes } = serviceWith();
    for (const who of [ADMIN, MODERATOR]) {
      const { code } = await failure(service.removeMember(who, 'pub-1', 'admin-1'));
      expect(code).toBe('CANT_REMOVE_ADMIN');
    }
    expect(changes).toEqual([]);
  });

  it('is a 404 for someone not on the team', async () => {
    const { code } = await failure(serviceWith().service.removeMember(ADMIN, 'pub-1', 'nobody'));
    expect(code).toBe('MEMBER_NOT_FOUND');
  });
});

// ---------------------------------------------------------------- joining

describe('FR-18 the invitation link', () => {
  it('says what it is for, to anyone with the link', async () => {
    expect(await serviceWith().service.inviteInfo(TOKEN, NOW)).toEqual({
      publisherName: 'Beth Aaron',
      publisherType: 'SHUL',
      email: 'chaim@example.com',
      expired: false,
    });
  });

  it('works until the second it expires, not after', async () => {
    const { service } = serviceWith();
    const justBefore = new Date(INVITE.expiresAt.getTime() - 1000);
    expect((await service.inviteInfo(TOKEN, justBefore)).expired).toBe(false);
    expect((await service.inviteInfo(TOKEN, INVITE.expiresAt)).expired).toBe(true);
  });

  it('is a 404 for a made-up, used or cancelled link', async () => {
    const { code } = await failure(serviceWith().service.inviteInfo('made-up', NOW));
    expect(code).toBe('INVITE_NOT_FOUND');
  });
});

describe('FR-18 joining', () => {
  const CHAIM = { id: 'chaim-1', isModerator: false };

  it('adds the invited person as a delegate', async () => {
    const { service, changes } = serviceWith();

    expect(await service.accept(CHAIM, TOKEN, NOW)).toEqual({
      publisherId: 'pub-1',
      publisherName: 'Beth Aaron',
    });
    expect(changes).toEqual([
      { join: { inviteId: 'inv-1', publisherId: 'pub-1', userId: 'chaim-1' } },
    ]);
  });

  it('matches the email whatever its capitals', async () => {
    const { service, changes } = serviceWith({ userEmail: 'Chaim@Example.com' });
    await service.accept(CHAIM, TOKEN, NOW);
    expect(changes).toHaveLength(1);
  });

  it('refuses a different account, so a forwarded link is no use (NFR-4)', async () => {
    const { service, changes } = serviceWith({ userEmail: 'someone-else@example.com' });
    const { error, code } = await failure(service.accept(CHAIM, TOKEN, NOW));
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(code).toBe('INVITE_WRONG_EMAIL');
    expect(changes).toEqual([]);
  });

  it('refuses an expired link', async () => {
    const { service, changes } = serviceWith();
    const { code } = await failure(service.accept(CHAIM, TOKEN, INVITE.expiresAt));
    expect(code).toBe('INVITE_EXPIRED');
    expect(changes).toEqual([]);
  });

  it('refuses a made-up link', async () => {
    const { code } = await failure(serviceWith().service.accept(CHAIM, 'made-up', NOW));
    expect(code).toBe('INVITE_NOT_FOUND');
  });
});

describe('FR-18 my publishers', () => {
  it('passes the list through', async () => {
    expect(await serviceWith().service.mine(ADMIN)).toEqual([]);
  });
});
