// The shared alert pieces: writing an alert Amazon will accept, choosing how
// it leaves the server, and that a failed send never breaks the request.
// Nothing is really sent.

import { Logger } from '@nestjs/common';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  chooseNotifier,
  MAX_SUBJECT,
  type Notifier,
  snsIsSetUp,
  subjectFor,
  topicNameFor,
  writeAlert,
} from '../notifications';
import { NotificationsService } from '../notifications.service';

/** All three SNS settings, with made-up values. */
const SNS = {
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'test-key-id',
  AWS_SECRET_ACCESS_KEY: 'test-secret',
};

/** A notifier where every call fails, to check nothing is thrown on. */
const BROKEN: Notifier = {
  createTopic: () => Promise.reject(new Error('SNS is down')),
  publish: () => Promise.reject(new Error('SNS is down')),
  deleteTopic: () => Promise.reject(new Error('SNS is down')),
};

beforeAll(() => {
  // The failure tests log errors on purpose; keep the output clean.
  Logger.overrideLogger(false);
});

describe('a subject Amazon will accept', () => {
  it('keeps a plain one as it is', () => {
    expect(subjectFor('Cancelled tonight: Tuesday Gemara')).toBe(
      'Cancelled tonight: Tuesday Gemara',
    );
  });

  it('drops Hebrew, which SNS refuses in a subject', () => {
    expect(subjectFor('Cancelled: שיעור בגמרא tonight')).toBe('Cancelled: tonight');
  });

  it('falls back when nothing is left', () => {
    expect(subjectFor('שיעור')).toBe('ShiurFinder');
    expect(subjectFor('   ')).toBe('ShiurFinder');
  });

  it('cuts a long one to the limit', () => {
    const subject = subjectFor('A shiur with a very long name. '.repeat(10));
    expect(subject.length).toBe(MAX_SUBJECT);
    expect(subject.endsWith('...')).toBe(true);
  });
});

describe('writing an alert', () => {
  it('puts a blank line between the lines', () => {
    const alert = writeAlert('arn:test', 'Cancelled', ['Tonight is off.', 'Sorry.']);
    expect(alert.message).toBe('Tonight is off.\n\nSorry.');
    expect(alert.topicArn).toBe('arn:test');
  });

  it('runs the subject through the Amazon rules', () => {
    expect(writeAlert('arn:test', 'שיעור', ['x']).subject).toBe('ShiurFinder');
  });
});

describe('a topic name per user', () => {
  it('uses the id, which Amazon allows as it is', () => {
    expect(topicNameFor('clx8k2m0000abc')).toBe('shiurfinder-user-clx8k2m0000abc');
  });
});

describe('SNS, the console, or nowhere', () => {
  it('uses SNS only with all three settings', () => {
    expect(snsIsSetUp(SNS)).toBe(true);
    for (const name of Object.keys(SNS)) {
      expect(snsIsSetUp({ ...SNS, [name]: '' })).toBe(false);
      expect(snsIsSetUp({ ...SNS, [name]: undefined })).toBe(false);
    }
  });

  it('sends nothing in tests, even with SNS set up', () => {
    expect(chooseNotifier({ ...SNS, NODE_ENV: 'test' })).toBeNull();
  });

  it('has a notifier outside tests, with or without SNS', () => {
    expect(chooseNotifier(SNS)).not.toBeNull();
    expect(chooseNotifier({})).not.toBeNull();
  });
});

describe('the service', () => {
  it('keeps alerts in a list when there is no notifier', async () => {
    const alerts = new NotificationsService(null);
    await alerts.send(writeAlert('arn:test', 'Hi', ['One.']));

    expect(alerts.sent).toHaveLength(1);
    expect(alerts.sent[0].subject).toBe('Hi');
  });

  it('records the topic it would have made', async () => {
    const alerts = new NotificationsService(null);
    const arn = await alerts.createTopicFor('user-1', 'a@example.com');

    expect(arn).not.toBeNull();
    expect(alerts.topics).toEqual([{ name: 'shiurfinder-user-user-1', email: 'a@example.com' }]);
  });

  it('a failed send never breaks the request', async () => {
    const alerts = new NotificationsService(BROKEN);
    await expect(alerts.send(writeAlert('arn:test', 'Hi', ['One.']))).resolves.toBeUndefined();
  });

  it('a failed topic leaves alerts off instead of throwing', async () => {
    const alerts = new NotificationsService(BROKEN);
    await expect(alerts.createTopicFor('user-1', 'a@example.com')).resolves.toBeNull();
  });

  it('a failed removal never stops an account being deleted', async () => {
    const alerts = new NotificationsService(BROKEN);
    await expect(alerts.removeTopic('arn:test')).resolves.toBeUndefined();
  });

  it('sends them all even when one fails', async () => {
    let seen = 0;
    const flaky: Notifier = {
      ...BROKEN,
      publish: (alert) => {
        seen += 1;
        return alert.subject === 'Bad' ? Promise.reject(new Error('no')) : Promise.resolve();
      },
    };
    const alerts = new NotificationsService(flaky);

    await alerts.sendAll([
      writeAlert('arn:a', 'Good', ['One.']),
      writeAlert('arn:b', 'Bad', ['Two.']),
      writeAlert('arn:c', 'Good', ['Three.']),
    ]);

    expect(seen).toBe(3);
  });
});
