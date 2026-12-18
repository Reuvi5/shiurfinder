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
import { writeAlert } from '../../core/notifications/notifications';
import { NotificationsService } from '../../core/notifications/notifications.service';
import type { PushMessage } from '../../core/notifications/push';
import { PushService } from '../../core/notifications/push.service';
import { PushQueries } from './alerts.push.queries';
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
    private readonly pushes: PushService,
    private readonly browsers: PushQueries,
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
   *
   * Each person gets a browser notification if they allowed one, and an email
   * through their SNS topic if they didn't (design document, Notifications).
   */
  async run(): Promise<number> {
    const due = await this.queries.findDueReminders(REMINDER_MINUTES);
    if (due.length === 0) return 0;

    await this.queries.recordReminders(
      due.map(({ userId, occurrenceId }) => ({ userId, occurrenceId })),
    );

    const subscribed = await this.browsers.findForUsers([...new Set(due.map((r) => r.userId))]);
    const byEmail = due.filter((r) => !subscribed.get(r.userId)?.length);
    const byBrowser = due.filter((r) => subscribed.get(r.userId)?.length);

    const [, gone] = await Promise.all([
      this.alerts.sendAll(byEmail.map(reminderAlert)),
      Promise.all(
        byBrowser.map((r) => this.pushes.send(subscribed.get(r.userId)!, reminderPush(r))),
      ),
    ]);

    // Browsers that have unsubscribed, so later alerts don't try them again.
    await this.browsers.removeGone([...new Set(gone.flat())]);

    this.logger.log(
      `Sent ${due.length} reminder(s): ${byBrowser.length} to a browser, ${byEmail.length} by email`,
    );
    return due.length;
  }
}

/** What a reminder email says, e.g. "Starting in 25 minutes: Daf Yomi". */
export function reminderAlert(reminder: DueReminder) {
  return writeAlert(reminder.topicArn, `Starting soon: ${reminder.title}`, [
    `${sentenceFor(reminder)}`,
    `It begins at ${reminder.startsAtLabel}.`,
    'You saved this shiur. You can turn reminders off on your account page.',
  ]);
}

/** The same reminder as a browser notification, which clicks through to the shiur. */
export function reminderPush(reminder: DueReminder): PushMessage {
  return {
    title: `Starting soon: ${reminder.title}`,
    body: sentenceFor(reminder),
    url: `/shiur/${reminder.occurrenceId}`,
  };
}

/** "Daf Yomi starts in 25 minutes at Congregation Beth Aaron." */
function sentenceFor(reminder: DueReminder): string {
  const where = reminder.shulName ? ` at ${reminder.shulName}` : '';
  // Never below one: "starts in 0 minutes" reads as though it already has.
  const minutes = Math.max(1, reminder.minutesAway);
  return `${reminder.title} starts in ${minutes} minute${minutes === 1 ? '' : 's'}${where}.`;
}
