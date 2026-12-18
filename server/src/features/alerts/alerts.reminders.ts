// "A saved shiur is about to start" (FR-15, SRS 2.6).
//
// Runs every minute, which is what NFR-3 asks for: a reminder is late by at
// most a minute. The design document's alternative, Render's scheduled jobs,
// costs money; this runs inside the server we already pay nothing for.
//
// Nothing is remembered between runs: each one asks the database what is due
// and hasn't gone out. A server that was asleep or restarting therefore picks
// up whatever it missed, instead of those reminders being lost.

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { NotificationsService } from '../../core/notifications/notifications.service';
import { writeAlert } from '../../core/notifications/notifications';
import { AlertsQueries, type DueReminder } from './alerts.queries';

/** How long before a shiur its reminder goes out. */
export const REMINDER_MINUTES = 30;

@Injectable()
export class RemindersJob {
  private readonly logger = new Logger('Alerts');

  /** A run that overruns a minute must not have a second one on top of it. */
  private running = false;

  constructor(
    private readonly queries: AlertsQueries,
    private readonly alerts: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async everyMinute(): Promise<void> {
    // Tests start the whole server; they shouldn't also start sending.
    if (process.env.NODE_ENV === 'test') return;
    if (this.running) {
      this.logger.warn('The last reminder run is still going; skipping this minute');
      return;
    }
    this.running = true;
    try {
      await this.run();
    } catch (error) {
      // Never let one bad minute stop every minute after it.
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Reminder run failed: ${reason}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * One pass: find what's due, write it down, then send.
   *
   * Written down first on purpose. If the server dies in between, somebody
   * misses one reminder; the other way round, every run would send the same
   * reminders again, every minute, until it came back.
   */
  async run(): Promise<number> {
    const due = await this.queries.findDueReminders(REMINDER_MINUTES);
    if (due.length === 0) return 0;

    await this.queries.recordReminders(
      due.map(({ userId, occurrenceId }) => ({ userId, occurrenceId })),
    );
    await this.alerts.sendAll(due.map(reminderAlert));

    this.logger.log(`Sent ${due.length} reminder(s)`);
    return due.length;
  }
}

/** What a reminder says, e.g. "Starting in 25 minutes: Daf Yomi". */
export function reminderAlert(reminder: DueReminder) {
  const where = reminder.shulName ? ` at ${reminder.shulName}` : '';
  const minutes = Math.max(1, reminder.minutesAway);
  return writeAlert(reminder.topicArn, `Starting soon: ${reminder.title}`, [
    `${reminder.title} starts in ${minutes} minute${minutes === 1 ? '' : 's'}${where}.`,
    `It begins at ${reminder.startsAtLabel}.`,
    'You saved this shiur. You can turn reminders off on your account page.',
  ]);
}
