// The SQL for publisher requests (FR-17).
//
// This file only reads and writes rows. Whether someone may ask (too many
// waiting already) is decided in publisher-requests.service.ts.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import type { PublisherRequestInput } from './publisher-requests.validation';

@Injectable()
export class PublisherRequestsQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** How many of this user's publishers are still waiting for a moderator. */
  async countPending(userId: string): Promise<number> {
    return this.prisma.teamMember.count({
      where: { userId, role: 'ADMIN', publisher: { approved: false } },
    });
  }

  /**
   * Adds the publisher, unapproved, with the user as its admin. All or
   * nothing: a failure never leaves a shul with nobody on its team.
   */
  async create(userId: string, request: PublisherRequestInput): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const { id } = await tx.publisher.create({
        data:
          request.type === 'SHUL'
            ? {
                type: 'SHUL',
                name: request.name,
                address: request.address,
                contact: request.contact,
              }
            : {
                type: 'MAGGID_SHIUR',
                name: request.name,
                bio: request.bio,
                contact: request.contact,
              },
        select: { id: true },
      });
      if (request.type === 'SHUL') {
        // Prisma can't write the geography column. Longitude first: ST_MakePoint(lng, lat).
        await tx.$executeRaw`
          UPDATE "Publisher"
          SET location = ST_SetSRID(ST_MakePoint(${request.lng}, ${request.lat}), 4326)::geography
          WHERE id = ${id};
        `;
      }
      await tx.teamMember.create({ data: { userId, publisherId: id, role: 'ADMIN' } });
      return id;
    });
  }

  /** The user's name and email, for the moderators' email. */
  async findUser(userId: string): Promise<{ name: string | null; email: string }> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { name: true, email: true },
    });
  }

  /** Every moderator's email (User.isModerator). */
  async moderatorEmails(): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { isModerator: true },
      select: { email: true },
    });
    return rows.map((row) => row.email);
  }
}
