// The SQL for the moderator page (FR-23).
//
// This file only reads and writes rows. Who may use it (moderators only) is
// decided in moderation.service.ts.

import { Injectable } from '@nestjs/common';
import type { PublisherType } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';

/** A publisher waiting for a moderator, with whoever asked for it. */
export interface PendingRow {
  id: string;
  type: PublisherType;
  name: string;
  address: string | null;
  contact: string | null;
  bio: string | null;
  createdAt: Date;
  admins: { name: string | null; email: string }[];
}

/** What's left to say about a publisher once it's approved or removed. */
export interface AnsweredRow {
  name: string;
  type: PublisherType;
  adminEmails: string[];
}

/** The team's admins: they asked, so they hear back. */
const ADMINS = {
  where: { role: 'ADMIN' as const },
  select: { user: { select: { name: true, email: true } } },
};

@Injectable()
export class ModerationQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** Every unapproved publisher, oldest first: whoever asked first hears back first. */
  async findPending(): Promise<PendingRow[]> {
    const rows = await this.prisma.publisher.findMany({
      where: { approved: false },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        type: true,
        name: true,
        address: true,
        contact: true,
        bio: true,
        createdAt: true,
        teamMembers: ADMINS,
      },
    });
    return rows.map(({ teamMembers, ...row }) => ({
      ...row,
      admins: teamMembers.map((member) => member.user),
    }));
  }

  /** Approves it. Null if it's missing or was already approved (e.g. by another moderator). */
  async approve(id: string): Promise<AnsweredRow | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.publisher.updateMany({
        where: { id, approved: false },
        data: { approved: true },
      });
      if (count === 0) return null;
      return answered(
        await tx.publisher.findUniqueOrThrow({
          where: { id },
          select: { name: true, type: true, teamMembers: ADMINS },
        }),
      );
    });
  }

  /**
   * Removes an unapproved publisher: its team and invites, rooms, and its
   * shiurim (a shul's go with it; a maggid shiur's own ones, with no shul,
   * are removed here so none is left with neither). Null if it's missing or
   * already approved: an approved one is never removed from this page.
   */
  async reject(id: string): Promise<AnsweredRow | null> {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.publisher.findFirst({
        where: { id, approved: false },
        select: { name: true, type: true, teamMembers: ADMINS },
      });
      if (!found) return null;
      await tx.shiur.deleteMany({ where: { maggidShiurId: id, shulId: null } });
      await tx.publisher.delete({ where: { id } });
      return answered(found);
    });
  }
}

function answered(row: {
  name: string;
  type: PublisherType;
  teamMembers: { user: { email: string } }[];
}): AnsweredRow {
  return {
    name: row.name,
    type: row.type,
    adminEmails: row.teamMembers.map((member) => member.user.email),
  };
}
