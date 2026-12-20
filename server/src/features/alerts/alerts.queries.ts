// Finding the reminders that are due, and writing down the ones that went
// out (FR-15). SQL only; what it means is in alerts.reminders.ts.

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';

/** One reminder waiting to go out. */
export interface DueReminder {
  userId: string;
  topicArn: string;
  occurrenceId: string;
  title: string;
  shulName: string | null;
  /** The start time as New York reads it, e.g. "8:00 PM". */
  startsAtLabel: string;
  minutesAway: number;
}

/** At most this many in one run, so a backlog can't hold the job open. */
const MOST_PER_RUN = 500;

@Injectable()
export class AlertsQueries {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saved dates starting within the next `minutes` that haven't been
   * reminded about yet.
   *
   * A save is either one date (`occurrenceId` set) or every week of a shiur
   * (`occurrenceId` null), so the join matches both. Someone who saved both
   * would appear twice, which DISTINCT ON stops: one reminder per person per
   * date, whatever they did to get it.
   *
   * Cancelled dates are skipped: FR-21 tells people a date is off, and this
   * would otherwise remind them to go to it.
   *
   * Someone with no SNS topic and no browser subscribed is left out: there is
   * nowhere to send to, and including them would write a SentAlert that stops
   * the reminder going out once they can be reached.
   */
  async findDueReminders(minutes: number): Promise<DueReminder[]> {
    return this.prisma.$queryRaw<DueReminder[]>`
      SELECT DISTINCT ON (u.id, o.id)
        u.id                                                 AS "userId",
        u."snsTopicArn"                                      AS "topicArn",
        o.id                                                 AS "occurrenceId",
        s.title                                              AS "title",
        shul.name                                            AS "shulName",
        to_char(o."startsAt" AT TIME ZONE 'America/New_York',
                'FMHH12:MI AM')                              AS "startsAtLabel",
        CEIL(EXTRACT(EPOCH FROM (o."startsAt" - NOW())) / 60)::int AS "minutesAway"
      FROM "SavedShiur" sv
      JOIN "User" u ON u.id = sv."userId"
      JOIN "Occurrence" o
        ON o."shiurId" = sv."shiurId"
       AND (sv."occurrenceId" IS NULL OR sv."occurrenceId" = o.id)
      JOIN "Shiur" s ON s.id = o."shiurId"
      LEFT JOIN "Publisher" shul ON shul.id = s."shulId"
      WHERE u."alertReminders" = true
        -- Reachable some way: their own SNS topic, or a browser they subscribed.
        -- Either alone is enough, and someone with neither is skipped here
        -- rather than later, so no SentAlert is written for a reminder that
        -- could never have arrived.
        AND (
          u."snsTopicArn" IS NOT NULL
          OR EXISTS (SELECT 1 FROM "PushSubscription" p WHERE p."userId" = u.id)
        )
        AND o."status" <> 'CANCELLED'
        AND o."startsAt" >  NOW()
        AND o."startsAt" <= NOW() + (${minutes} * INTERVAL '1 minute')
        AND NOT EXISTS (
          SELECT 1 FROM "SentAlert" a
          WHERE a."userId" = u.id AND a."occurrenceId" = o.id AND a."kind" = 'reminder'
        )
      ORDER BY u.id, o.id, o."startsAt"
      LIMIT ${MOST_PER_RUN};
    `;
  }

  /**
   * Writes down that these reminders went out, so the next run skips them.
   *
   * skipDuplicates as well as the unique index: two runs overlapping would
   * otherwise make the whole insert fail and every reminder in it go out
   * again a minute later.
   */
  async recordReminders(sent: { userId: string; occurrenceId: string }[]): Promise<void> {
    if (sent.length === 0) return;
    await this.prisma.sentAlert.createMany({
      data: sent.map(({ userId, occurrenceId }) => ({ userId, occurrenceId, kind: 'reminder' })),
      skipDuplicates: true,
    });
  }
}
