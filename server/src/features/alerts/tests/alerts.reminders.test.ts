// The every-minute reminder job (FR-15): what it sends, and that it writes
// each one down before sending so nobody is reminded twice.

import { Logger } from '@nestjs/common';
import { beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../../../core/notifications/notifications.service';
import type { AlertsQueries, DueReminder } from '../alerts.queries';
import { reminderAlert, RemindersJob } from '../alerts.reminders';

const DUE: DueReminder = {
  userId: 'user-1',
  topicArn: 'arn:aws:sns:us-east-1:1:shiurfinder-user-1',
  occurrenceId: 'occ-1',
  title: 'Daf Yomi',
  shulName: 'Congregation Beth Aaron',
  startsAtLabel: '8:00 PM',
  minutesAway: 25,
};

beforeAll(() => {
  Logger.overrideLogger(false);
});

/** The job with a fake database. `order` shows what it did, and when. */
function jobWith(due: DueReminder[]) {
  const order: string[] = [];
  const recorded: { userId: string; occurrenceId: string }[] = [];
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

  const alerts = new NotificationsService(null);
  const job = new RemindersJob(queries, alerts);
  return { job, alerts, order, recorded };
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
    const alert = reminderAlert({ ...DUE, shulName: null });
    expect(alert.message).toContain('Daf Yomi starts in 25 minutes.');
  });

  it('says one minute, not one minutes', () => {
    expect(reminderAlert({ ...DUE, minutesAway: 1 }).message).toContain('starts in 1 minute at');
  });

  it('never counts down past one, however close it is', () => {
    expect(reminderAlert({ ...DUE, minutesAway: 0 }).message).toContain('starts in 1 minute at');
  });
});

describe('one run of the job', () => {
  it('does nothing when nothing is due', async () => {
    const { job, alerts, recorded } = jobWith([]);

    expect(await job.run()).toBe(0);
    expect(alerts.sent).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  it('sends one alert for each reminder due', async () => {
    const { job, alerts } = jobWith([DUE, { ...DUE, occurrenceId: 'occ-2', title: 'Halacha' }]);

    expect(await job.run()).toBe(2);
    expect(alerts.sent.map((alert) => alert.subject)).toEqual([
      'Starting soon: Daf Yomi',
      'Starting soon: Halacha',
    ]);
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
    const job = new RemindersJob(queries, new NotificationsService(null));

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
