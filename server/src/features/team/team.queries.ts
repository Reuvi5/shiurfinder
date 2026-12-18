// The SQL for teams (FR-18).
//
// This file only reads and writes rows. Who may see or change a team is
// decided in team.service.ts.

import { Injectable } from '@nestjs/common';
import type { PublisherType, TeamRole } from '@prisma/client';
import type { MyPublisher } from '@shiurfinder/shared';
import { PrismaService } from '../../core/database/prisma.service';

/** A team as stored: the publisher, its people, and its open invitations. */
export interface TeamRow {
  publisher: { id: string; name: string; type: PublisherType; approved: boolean };
  members: { userId: string; name: string | null; email: string; role: TeamRole }[];
  invites: { id: string; email: string; expiresAt: Date; createdAt: Date }[];
}

/** An invitation found by its link's token, with the publisher it's for. */
export interface InviteRow {
  id: string;
  publisherId: string;
  email: string;
  expiresAt: Date;
  publisher: { name: string; type: PublisherType };
}

@Injectable()
export class TeamQueries {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- reading

  /** Every publisher the user is on the team of, A to Z. */
  async myPublishers(userId: string): Promise<MyPublisher[]> {
    const rows = await this.prisma.teamMember.findMany({
      where: { userId },
      orderBy: { publisher: { name: 'asc' } },
      select: {
        role: true,
        publisher: { select: { id: true, name: true, type: true, approved: true } },
      },
    });
    return rows.map((row) => ({ ...row.publisher, role: row.role }));
  }

  /** The user's role on this team, or null if they aren't on it. */
  async roleOf(userId: string, publisherId: string): Promise<TeamRole | null> {
    const row = await this.prisma.teamMember.findUnique({
      where: { userId_publisherId: { userId, publisherId } },
      select: { role: true },
    });
    return row?.role ?? null;
  }

  /** The whole team, or null if the publisher doesn't exist. */
  async findTeam(publisherId: string): Promise<TeamRow | null> {
    const row = await this.prisma.publisher.findUnique({
      where: { id: publisherId },
      select: {
        id: true,
        name: true,
        type: true,
        approved: true,
        teamMembers: {
          select: { role: true, user: { select: { id: true, name: true, email: true } } },
        },
        teamInvites: { select: { id: true, email: true, expiresAt: true, createdAt: true } },
      },
    });
    if (!row) return null;
    const { teamMembers, teamInvites, ...publisher } = row;
    return {
      publisher,
      members: teamMembers.map(({ role, user }) => ({
        userId: user.id,
        name: user.name,
        email: user.email,
        role,
      })),
      invites: teamInvites,
    };
  }

  /** The user's name and email. */
  async findUser(userId: string): Promise<{ name: string | null; email: string }> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, email: true },
    });
  }

  // ---------------------------------------------------------------- invitations

  /** True if someone with this email is already on the team (any capitals). */
  async hasMemberWithEmail(publisherId: string, email: string): Promise<boolean> {
    const count = await this.prisma.teamMember.count({
      where: { publisherId, user: { email: { equals: email, mode: 'insensitive' } } },
    });
    return count > 0;
  }

  /** How many invitations are waiting, leaving out `email`'s (inviting it again replaces it). */
  async countInvites(publisherId: string, exceptEmail: string): Promise<number> {
    return this.prisma.teamInvite.count({ where: { publisherId, email: { not: exceptEmail } } });
  }

  /** Adds the invitation, or replaces the old one to the same email with a new link. */
  async saveInvite(invite: {
    publisherId: string;
    email: string;
    tokenHash: string;
    invitedById: string;
    expiresAt: Date;
  }): Promise<void> {
    const { publisherId, email, ...rest } = invite;
    await this.prisma.teamInvite.upsert({
      where: { publisherId_email: { publisherId, email } },
      create: invite,
      update: { ...rest, createdAt: new Date() },
    });
  }

  /** Cancels one invitation. False if this team has no such invitation. */
  async deleteInvite(publisherId: string, inviteId: string): Promise<boolean> {
    const { count } = await this.prisma.teamInvite.deleteMany({
      where: { id: inviteId, publisherId },
    });
    return count > 0;
  }

  /** The invitation a link's token belongs to, or null. */
  async findInvite(tokenHash: string): Promise<InviteRow | null> {
    return this.prisma.teamInvite.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        publisherId: true,
        email: true,
        expiresAt: true,
        publisher: { select: { name: true, type: true } },
      },
    });
  }

  /**
   * Adds the user as a delegate and uses up the invitation, together. Someone
   * already on the team keeps their role, so an admin can't be made a
   * delegate by accepting an old invite.
   */
  async join(inviteId: string, publisherId: string, userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.teamMember.upsert({
        where: { userId_publisherId: { userId, publisherId } },
        create: { userId, publisherId, role: 'DELEGATE' },
        update: {},
      }),
      this.prisma.teamInvite.delete({ where: { id: inviteId } }),
    ]);
  }

  // ---------------------------------------------------------------- members

  /** Takes someone off the team. */
  async removeMember(publisherId: string, userId: string): Promise<void> {
    await this.prisma.teamMember.delete({
      where: { userId_publisherId: { userId, publisherId } },
    });
  }
}
