// All the database reads and writes for saves, follows and My Schedule
// (FR-11, FR-12).
//
// Every query takes the signed-in user's id and only touches their own rows,
// so nobody can see or change someone else's saves or follows (NFR-5).
// Saves and follows use the normal Prisma client. findSchedule is raw SQL only
// because it needs each shul's lat/lng from the PostGIS `location` column.
// See docs/architecture.md, "Database notes".

import { Injectable } from '@nestjs/common';
import type { SaveScope } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { SCHEDULE_DAYS, SCHEDULE_MAX_ITEMS } from './schedule.constants';

// ---------------------------------------------------------------- row shapes

/** The date being saved, and its shiur. */
export interface OccurrenceRow {
  occurrenceId: string;
  shiurId: string;
  kind: 'WEEKLY' | 'FEATURED';
}

/** One date on My Schedule, straight from the database. */
export interface ScheduleRow {
  occurrenceId: string;
  shiurId: string;
  kind: 'WEEKLY' | 'FEATURED';
  title: string;
  startsAt: Date;
  endsAt: Date | null;
  durationMinutes: number | null;
  daysOfWeek: number[];
  status: 'ON' | 'CHANGED' | 'REPORTED' | 'CANCELLED';
  reason: string | null;
  topic: string | null;
  language: string | null;
  flyerUrl: string | null;
  shulId: string | null;
  shulName: string | null;
  shulAddress: string | null;
  maggidShiurId: string | null;
  maggidShiurName: string | null;
  room: string | null;
  lat: number | null;
  lng: number | null;
  shiurCreatedAt: Date;
  savedThisDate: boolean;
  savedEveryWeek: boolean;
  followedId: string | null;
  followedName: string | null;
}

/**
 * The shiur's publisher is approved: the shul if there is one, otherwise the
 * maggid shiur. Same rule as the shiur page (shiur-page.queries.ts), so you
 * can only save what you can see (NFR-4).
 */
const VISIBLE_SHIUR = {
  OR: [{ shul: { approved: true } }, { shulId: null, maggidShiur: { approved: true } }],
};

@Injectable()
export class ScheduleQueries {
  constructor(private readonly prisma: PrismaService) {}

  // ---------------------------------------------------------------- saves (FR-11)

  /** A date the public can see, with its shiur. Null if missing or unapproved. */
  async findVisibleOccurrence(occurrenceId: string): Promise<OccurrenceRow | null> {
    const row = await this.prisma.occurrence.findFirst({
      where: { id: occurrenceId, shiur: VISIBLE_SHIUR },
      select: { id: true, shiurId: true, shiur: { select: { kind: true } } },
    });
    return row ? { occurrenceId: row.id, shiurId: row.shiurId, kind: row.shiur.kind } : null;
  }

  /** The date's shiur id, approved or not. Null if the date doesn't exist. */
  async findShiurIdOf(occurrenceId: string): Promise<string | null> {
    const row = await this.prisma.occurrence.findUnique({
      where: { id: occurrenceId },
      select: { shiurId: true },
    });
    return row?.shiurId ?? null;
  }

  /** How this user saved this date: "this date", "every week", both or neither. */
  async saveStatus(userId: string, shiurId: string, occurrenceId: string) {
    const saves = await this.prisma.savedShiur.findMany({
      where: {
        userId,
        shiurId,
        OR: [{ scope: 'EVERY_WEEK' }, { scope: 'ONE_DATE', occurrenceId }],
      },
      select: { scope: true },
    });
    return {
      thisDate: saves.some((save) => save.scope === 'ONE_DATE'),
      everyWeek: saves.some((save) => save.scope === 'EVERY_WEEK'),
    };
  }

  /**
   * Saves a date or every week of a shiur. Saving twice is fine, it stays one save.
   *
   * "Every week" has no occurrenceId, and the database's unique rule counts
   * every empty occurrenceId as different. So it checks first, or each click
   * would add another row.
   */
  async addSave(userId: string, shiurId: string, occurrenceId: string, scope: SaveScope) {
    const where =
      scope === 'ONE_DATE'
        ? { userId, shiurId, scope, occurrenceId }
        : { userId, shiurId, scope, occurrenceId: null };
    const existing = await this.prisma.savedShiur.findFirst({ where, select: { id: true } });
    if (!existing) await this.prisma.savedShiur.create({ data: where });
  }

  /** Removes the "this date" or "every week" save. Nothing happens if there wasn't one. */
  async removeSave(userId: string, shiurId: string, occurrenceId: string, scope: SaveScope) {
    await this.prisma.savedShiur.deleteMany({
      where:
        scope === 'ONE_DATE'
          ? { userId, shiurId, scope, occurrenceId }
          : { userId, shiurId, scope },
    });
  }

  // ---------------------------------------------------------------- follows (FR-12)

  /** True if the shul or maggid shiur exists and a moderator approved it (NFR-4). */
  async isApprovedPublisher(publisherId: string): Promise<boolean> {
    const count = await this.prisma.publisher.count({
      where: { id: publisherId, approved: true },
    });
    return count > 0;
  }

  async isFollowing(userId: string, publisherId: string): Promise<boolean> {
    const count = await this.prisma.follow.count({ where: { userId, publisherId } });
    return count > 0;
  }

  /** Follows a publisher. Following twice is fine: the unique rule keeps it one row. */
  async follow(userId: string, publisherId: string): Promise<void> {
    await this.prisma.follow.upsert({
      where: { userId_publisherId: { userId, publisherId } },
      create: { userId, publisherId },
      update: {},
    });
  }

  /**
   * Everyone the user follows, A to Z. A publisher that's no longer approved
   * is left out, the same as everywhere else (NFR-4).
   */
  async findFollowing(
    userId: string,
  ): Promise<{ id: string; name: string; type: 'SHUL' | 'MAGGID_SHIUR' }[]> {
    const follows = await this.prisma.follow.findMany({
      where: { userId, publisher: { approved: true } },
      select: { publisher: { select: { id: true, name: true, type: true } } },
      orderBy: { publisher: { name: 'asc' } },
    });
    return follows.map((follow) => follow.publisher);
  }

  /** Nothing happens if they weren't following. */
  async unfollow(userId: string, publisherId: string): Promise<void> {
    await this.prisma.follow.deleteMany({ where: { userId, publisherId } });
  }

  // ---------------------------------------------------------------- My Schedule (FR-11, FR-12)

  /**
   * The user's dates in the next SCHEDULE_DAYS, soonest first: dates they
   * saved, every date of a shiur they saved "every week", and every date of
   * the shuls and maggidei shiur they follow.
   *
   * Changed and cancelled dates stay in, so the page can highlight them
   * (FR-11). A shiur at an unapproved shul is left out, and an unapproved
   * maggid shiur's name is hidden, the same as everywhere else (NFR-4).
   */
  async findSchedule(userId: string): Promise<ScheduleRow[]> {
    return this.prisma.$queryRaw<ScheduleRow[]>`
      SELECT
        o.id                            AS "occurrenceId",
        s.id                            AS "shiurId",
        s."kind"                        AS "kind",
        s."title"                       AS "title",
        o."startsAt"                    AS "startsAt",
        o."endsAt"                      AS "endsAt",
        s."durationMinutes"             AS "durationMinutes",
        s."daysOfWeek"                  AS "daysOfWeek",
        o."status"                      AS "status",
        o."reason"                      AS "reason",
        t."name"                        AS "topic",
        l."name"                        AS "language",
        s."flyerUrl"                    AS "flyerUrl",
        shul.id                         AS "shulId",
        shul."name"                     AS "shulName",
        shul."address"                  AS "shulAddress",
        rav.id                          AS "maggidShiurId",
        rav."name"                      AS "maggidShiurName",
        -- A room set on this one date overrides the shiur's usual room.
        COALESCE(ro2."name", ro."name") AS "room",
        ST_Y(shul.location::geometry)   AS "lat",
        ST_X(shul.location::geometry)   AS "lng",
        s."createdAt"                   AS "shiurCreatedAt",
        EXISTS (
          SELECT 1 FROM "SavedShiur" sv
          WHERE sv."userId" = ${userId} AND sv."occurrenceId" = o.id AND sv."scope" = 'ONE_DATE'
        )                               AS "savedThisDate",
        EXISTS (
          SELECT 1 FROM "SavedShiur" sv
          WHERE sv."userId" = ${userId} AND sv."shiurId" = s.id AND sv."scope" = 'EVERY_WEEK'
        )                               AS "savedEveryWeek",
        followed.id                     AS "followedId",
        followed."name"                 AS "followedName"
      FROM "Occurrence" o
      JOIN "Shiur" s ON o."shiurId" = s.id
      LEFT JOIN "Publisher" shul ON s."shulId" = shul.id AND shul."approved" = true
      LEFT JOIN "Publisher" rav  ON s."maggidShiurId" = rav.id AND rav."approved" = true
      -- The followed publisher that brings this date in. Following both the
      -- shul and the maggid shiur names the shul, so it's shown once.
      LEFT JOIN LATERAL (
        SELECT p.id, p."name"
        FROM "Follow" f
        JOIN "Publisher" p ON p.id = f."publisherId"
        WHERE f."userId" = ${userId} AND p.id IN (shul.id, rav.id)
        ORDER BY (p.id = shul.id) DESC
        LIMIT 1
      ) followed ON true
      LEFT JOIN "Room"      ro   ON s."roomId" = ro.id
      LEFT JOIN "Room"      ro2  ON o."roomId" = ro2.id
      LEFT JOIN "Topic"     t    ON s."topicId" = t.id
      LEFT JOIN "Language"  l    ON s."languageId" = l.id
      WHERE
        -- Approved shul; or no shul and an approved maggid shiur (shiur-page.queries.ts).
        (shul.id IS NOT NULL OR (s."shulId" IS NULL AND rav.id IS NOT NULL))
        AND o."startsAt" >= NOW()
        AND o."startsAt" <  NOW() + (${SCHEDULE_DAYS} * INTERVAL '1 day')
        AND (
          followed.id IS NOT NULL
          OR EXISTS (
            SELECT 1 FROM "SavedShiur" sv
            WHERE sv."userId" = ${userId}
              AND sv."shiurId" = s.id
              AND (sv."scope" = 'EVERY_WEEK' OR sv."occurrenceId" = o.id)
          )
        )
      ORDER BY o."startsAt" ASC
      LIMIT ${SCHEDULE_MAX_ITEMS};
    `;
  }
}
