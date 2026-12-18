// The logic behind a publisher's team (FR-18). No SQL here.
//
// Who may do what (NFR-4):
//   - see the team: anyone on it, or a moderator. Anyone else gets the same
//     404 as a missing publisher, so nobody learns who is on which team.
//   - invite, cancel an invitation, remove a delegate: the team's ADMIN, or
//     a moderator.
//   - leave: a delegate can take themselves off. Nobody removes an ADMIN
//     here: changing the admin is a moderator's job (FR-23, not built yet).
//
// Invitations: the link holds a random token; only its sha256 is saved, so
// the database alone can't be used to join. Only the account with the
// invited email can accept (it's verified, since signing in needs that).

import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { InviteInfo, JoinedTeam, MyPublisher, Team } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { webOrigins } from '../../core/config/web-origins';
import { EmailService } from '../../core/email/email.service';
import { INVITE_DAYS, MAX_PENDING_INVITES } from './team.constants';
import { inviteMessage } from './team.emails';
import { TeamQueries, type InviteRow, type TeamRow } from './team.queries';
import type { NewInviteInput } from './team.validation';

@Injectable()
export class TeamService {
  constructor(
    private readonly queries: TeamQueries,
    private readonly emails: EmailService,
  ) {}

  // ---------------------------------------------------------------- the team

  /** The publishers the user is on the team of (for the portal and /account). */
  mine(user: SignedInUser): Promise<MyPublisher[]> {
    return this.queries.myPublishers(user.id);
  }

  /** The team, for someone on it or a moderator. */
  async team(user: SignedInUser, publisherId: string): Promise<Team> {
    const { row, canManage } = await this.access(user, publisherId);
    return toTeam(row, canManage);
  }

  /** Emails an invitation to join as a delegate. Inviting the same email again sends a new link. */
  async invite(
    user: SignedInUser,
    publisherId: string,
    input: NewInviteInput,
    now: Date = new Date(),
  ): Promise<void> {
    const { row } = await this.manage(user, publisherId);

    if (await this.queries.hasMemberWithEmail(publisherId, input.email)) {
      throw new ConflictException({
        code: 'ALREADY_ON_TEAM',
        message: 'That person is already on the team.',
      });
    }
    if ((await this.queries.countInvites(publisherId, input.email)) >= MAX_PENDING_INVITES) {
      throw new BadRequestException({
        code: 'TOO_MANY_INVITES',
        message: `This team already has ${MAX_PENDING_INVITES} invitations waiting. Cancel some first.`,
      });
    }

    const token = randomBytes(32).toString('base64url');
    await this.queries.saveInvite({
      publisherId,
      email: input.email,
      tokenHash: hashToken(token),
      invitedById: user.id,
      expiresAt: new Date(now.getTime() + INVITE_DAYS * 24 * 60 * 60_000),
    });

    const inviter = await this.queries.findUser(user.id);
    const joinUrl = `${webOrigins()[0]}/join?token=${token}`;
    await this.emails.send(inviteMessage(input.email, row.publisher, inviter.name, joinUrl));
  }

  /** Cancels an invitation, so its link stops working. */
  async cancelInvite(user: SignedInUser, publisherId: string, inviteId: string): Promise<void> {
    await this.manage(user, publisherId);
    if (!(await this.queries.deleteInvite(publisherId, inviteId))) {
      throw new NotFoundException({
        code: 'INVITE_NOT_FOUND',
        message: 'That invitation was already used or cancelled.',
      });
    }
  }

  /** Takes a delegate off the team: by the admin or a moderator, or by themselves (leaving). */
  async removeMember(user: SignedInUser, publisherId: string, memberId: string): Promise<void> {
    const { row, canManage } = await this.access(user, publisherId);
    const member = row.members.find((m) => m.userId === memberId);

    if (!member) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'That person is not on the team.',
      });
    }
    if (memberId !== user.id && !canManage) throw noPermission();
    if (member.role === 'ADMIN') {
      throw new BadRequestException({
        code: 'CANT_REMOVE_ADMIN',
        message: "The team's admin can't be removed. Ask a moderator to change the admin.",
      });
    }
    await this.queries.removeMember(publisherId, memberId);
  }

  // ---------------------------------------------------------------- joining

  /** What the /join page shows. Anyone with the link may see it, signed in or not. */
  async inviteInfo(token: string, now: Date = new Date()): Promise<InviteInfo> {
    const invite = await this.findInvite(token);
    return {
      publisherName: invite.publisher.name,
      publisherType: invite.publisher.type,
      email: invite.email,
      expired: invite.expiresAt.getTime() <= now.getTime(),
    };
  }

  /** Joins the team as a delegate, if the link is still good and it's the invited email. */
  async accept(user: SignedInUser, token: string, now: Date = new Date()): Promise<JoinedTeam> {
    const invite = await this.findInvite(token);

    if (invite.expiresAt.getTime() <= now.getTime()) {
      throw new BadRequestException({
        code: 'INVITE_EXPIRED',
        message: 'This invitation has expired. Ask for a new one.',
      });
    }
    const { email } = await this.queries.findUser(user.id);
    if (email.toLowerCase() !== invite.email) {
      throw new ForbiddenException({
        code: 'INVITE_WRONG_EMAIL',
        message: `This invitation is for ${invite.email}. Sign in with that email to accept it.`,
      });
    }

    await this.queries.join(invite.id, invite.publisherId, user.id);
    return { publisherId: invite.publisherId, publisherName: invite.publisher.name };
  }

  // ---------------------------------------------------------------- checks

  /** The team and whether the user may change it. 404 for someone not on it (not even a hint it exists). */
  private async access(
    user: SignedInUser,
    publisherId: string,
  ): Promise<{ row: TeamRow; canManage: boolean }> {
    const [row, role] = await Promise.all([
      this.queries.findTeam(publisherId),
      this.queries.roleOf(user.id, publisherId),
    ]);
    if (!row || (!role && !user.isModerator)) {
      throw new NotFoundException({
        code: 'TEAM_NOT_FOUND',
        message: 'That team could not be found.',
      });
    }
    return { row, canManage: role === 'ADMIN' || user.isModerator };
  }

  /** Like access(), but 403 for a delegate: only the admin or a moderator changes the team. */
  private async manage(user: SignedInUser, publisherId: string): Promise<{ row: TeamRow }> {
    const { row, canManage } = await this.access(user, publisherId);
    if (!canManage) throw noPermission();
    return { row };
  }

  private async findInvite(token: string): Promise<InviteRow> {
    const invite = await this.queries.findInvite(hashToken(token));
    if (!invite) {
      throw new NotFoundException({
        code: 'INVITE_NOT_FOUND',
        message: 'That invitation was already used or cancelled.',
      });
    }
    return invite;
  }
}

// ---------------------------------------------------------------- helpers

/** What's saved for an invitation's token. The same token always gives the same hash. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** The team as the website gets it: admins first, then A to Z; invitations newest first. */
export function toTeam(row: TeamRow, canManage: boolean): Team {
  const members = [...row.members].sort(
    (a, b) =>
      (a.role === 'ADMIN' ? 0 : 1) - (b.role === 'ADMIN' ? 0 : 1) ||
      (a.name ?? a.email).localeCompare(b.name ?? b.email),
  );
  const invites = canManage
    ? [...row.invites]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(({ id, email, expiresAt }) => ({ id, email, expiresAt: expiresAt.toISOString() }))
    : [];
  return { publisher: row.publisher, canManage, members, invites };
}

function noPermission() {
  return new ForbiddenException({
    code: 'NO_PERMISSION',
    message: "You don't have permission to do that.",
  });
}
