// The every-minute reminder job (FR-15): what it sends, who gets a browser
// notification rather than an email, and that it writes each one down before
// sending so nobody is reminded twice.

import { Logger } from '@nestjs/common';
import { beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import type { BrowserSubscription } from '../../../core/notifications/push';
import { PushService } from '../../../core/notifications/push.service';
import type { PushQueries } from '../alerts.push.queries';
import type { AlertsQueries, DueReminder } from '../alerts.queries';
import { reminderAlert, reminderPush, RemindersJob } from '../alerts.reminders';

const DUE: DueReminder = {
  userId: 'user-1',
  topicArn: 'arn:aws:sns:us-east-1:1:shiurfinder-user-1',
  occurrenceId: 'occ-1',
  title: 'Daf Yomi',
  shulName: 'Congregation Beth Aaron',
  startsAtLabel: '8:00 PM',
  minutesAway: 25,
};

const BROWSER: BrowserSubscription = {
  endpoint: 'https://push.example.test/abc',
  p256dh: 'key',
  auth: 'secret',
};

beforeAll(() => {
  Logger.overrideLogger(false);
});

/**
 * The job with a fake database. `subscribed` says who has a browser; anyone
 * not in it gets an email instead.
 */
function jobWith(due: DueReminder[], subscribed: Record<string, BrowserSubscription[]> = {}) {
  const order: string[] = [];
  const recorded: { userId: string; occurrenceId: string }[] = [];
  const removed: string[] = [];

  const queries = {
    findDueReminders: async () => {
      order.push('found');
      return due;
    },
    recordReminders: async (sent: { userId: string; occurrenceId: string }[]) => {
      order.push('recorded');
      recorded.push(...sent);
    },
  } as unknown as AlertsQueries;

  const browsers = {
    findForUsers: async (userIds: string[]) =>
      new Map(userIds.map((id) => [id, subscribed[id] ?? []])),
    removeGone: async (endpoints: string[]) => {
      removed.push(...endpoints);
    },
  } as unknown as PushQueries;

  const alerts = new NotificationsService(null);
  // No sender and no key: notifications are kept in `pushes.sent`.
  const pushes = new PushService(null, null);
  const job = new RemindersJob(queries, alerts, pushes, browsers);
  return { job, alerts, pushes, order, recorded, removed };
}

describe('what a reminder says', () => {
  it('names the shiur, the shul and how long there is', () => {
    const alert = reminderAlert(DUE);

    expect(alert.subject).toBe('Starting soon: Daf Yomi');
    expect(alert.message).toContain('Daf Yomi starts in 25 minutes at Congregation Beth Aaron.');
    expect(alert.message).toContain('It begins at 8:00 PM.');
    expect(alert.topicArn).toBe(DUE.topicArn);
  });

  it('leaves out a shul it has no name for (a maggid shiur on their own)', () => {
    expect(reminderAlert({ ...DUE, shulName: null }).message).toContain(
      'Daf Yomi starts in 25 minutes.',
    );
  });

  it('says one minute, not one minutes', () => {
    expect(reminderAlert({ ...DUE, minutesAway: 1 }).message).toContain('starts in 1 minute at');
  });

  it('never counts down past one, however close it is', () => {
    expect(reminderAlert({ ...DUE, minutesAway: 0 }).message).toContain('starts in 1 minute at');
  });

  it('as a notification, says the same and clicks through to the shiur', () => {
    expect(reminderPush(DUE)).toEqual({
      title: 'Starting soon: Daf Yomi',
      body: 'Daf Yomi starts in 25 minutes at Congregation Beth Aaron.',
      url: '/shiur/occ-1',
    });
  });
});

describe('one run of the job', () => {
  it('does nothing when nothing is due', async () => {
    const { job, alerts, recorded } = jobWith([]);

    expect(await job.run()).toBe(0);
    expect(alerts.sent).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  it('emails someone with no browser subscribed', async () => {
    const { job, alerts, pushes } = jobWith([DUE]);

    expect(await job.run()).toBe(1);
    expect(alerts.sent.map((a) => a.subject)).toEqual(['Starting soon: Daf Yomi']);
    expect(pushes.sent).toHaveLength(0);
  });

  // The design document: a browser notification when they allowed one,
  // otherwise an email. Not both.
  it('notifies a subscribed browser instead of emailing', async () => {
    const { job, alerts, pushes } = jobWith([DUE], { 'user-1': [BROWSER] });

    expect(await job.run()).toBe(1);
    expect(pushes.sent.map((p) => p.message.title)).toEqual(['Starting soon: Daf Yomi']);
    expect(alerts.sent).toHaveLength(0);
  });

  it('notifies every browser that person has', async () => {
    const second = { ...BROWSER, endpoint: 'https://push.example.test/def' };
    const { job, pushes } = jobWith([DUE], { 'user-1': [BROWSER, second] });
    await job.run();

    expect(pushes.sent.map((p) => p.endpoint)).toEqual([BROWSER.endpoint, second.endpoint]);
  });

  it('sends each person the way that suits them, in one run', async () => {
    const other = { ...DUE, userId: 'user-2', topicArn: 'arn:two' };
    const { job, alerts, pushes } = jobWith([DUE, other], { 'user-1': [BROWSER] });

    expect(await job.run()).toBe(2);
    expect(pushes.sent).toHaveLength(1);
    expect(alerts.sent.map((a) => a.topicArn)).toEqual(['arn:two']);
  });

  // The order matters: the other way round, a server that died in between
  // would send the same reminders again every minute until it came back.
  it('writes each one down before sending it', async () => {
    const { job, order, recorded } = jobWith([DUE]);
    await job.run();

    expect(order).toEqual(['found', 'recorded']);
    expect(recorded).toEqual([{ userId: 'user-1', occurrenceId: 'occ-1' }]);
  });

  it('records exactly what it found, so the next run skips it', async () => {
    const { job, recorded } = jobWith([DUE, { ...DUE, userId: 'user-2' }]);
    await job.run();

    expect(recorded).toEqual([
      { userId: 'user-1', occurrenceId: 'occ-1' },
      { userId: 'user-2', occurrenceId: 'occ-1' },
    ]);
  });
});

describe('the minute tick', () => {
  it('sends nothing in tests, even when something is due', async () => {
    const { job, alerts } = jobWith([DUE]);
    await job.everyMinute();

    expect(alerts.sent).toHaveLength(0);
  });

  it('a failing run never stops the minutes after it', async () => {
    const queries = {
      findDueReminders: async () => {
        throw new Error('the database is down');
      },
    } as unknown as AlertsQueries;
    const browsers = {} as unknown as PushQueries;
    const job = new RemindersJob(
      queries,
      new NotificationsService(null),
      new PushService(null, null),
      browsers,
    );

    await expect(job.run()).rejects.toThrow('the database is down');
    // everyMinute catches it, so the scheduler keeps calling.
    await expect(withoutTestGuard(job)).resolves.toBeUndefined();
  });
});

/** everyMinute() with NODE_ENV put back, so the guard doesn't hide the test. */
async function withoutTestGuard(job: RemindersJob): Promise<void> {
  const was = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  try {
    await job.everyMinute();
  } finally {
    process.env.NODE_ENV = was;
  }
}
