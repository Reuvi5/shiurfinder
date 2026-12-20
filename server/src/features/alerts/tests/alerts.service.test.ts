// What the server does with a message Amazon posted (FR-15). Whether Amazon
// really sent it is alerts.sns.test.ts; by here that's already been checked.

import { Logger } from '@nestjs/common';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { SnsMessage } from '../alerts.sns';
import { AlertsService } from '../alerts.service';

const BASE: SnsMessage = {
  Type: 'Notification',
  MessageId: 'id-1',
  TopicArn: 'arn:aws:sns:us-east-1:1:shiurfinder-events',
  Message: '{"kind":"cancelled"}',
  Timestamp: '2026-12-18T15:00:00.000Z',
  Signature: 'sig',
  SignatureVersion: '2',
  SigningCertURL: 'https://sns.us-east-1.amazonaws.com/a.pem',
};

const realFetch = globalThis.fetch;

beforeAll(() => {
  Logger.overrideLogger(false);
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Records every URL fetched, and answers however the test says. */
function watchFetch(answer: { ok: boolean; status?: number } | Error) {
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url));
    if (answer instanceof Error) throw answer;
    return { ok: answer.ok, status: answer.status ?? 200 } as Response;
  }) as typeof fetch;
  return asked;
}

describe('a subscription confirmation', () => {
  it('accepts it by opening the link Amazon sent', async () => {
    const asked = watchFetch({ ok: true });
    const alerts = new AlertsService();

    await alerts.receive({
      ...BASE,
      Type: 'SubscriptionConfirmation',
      SubscribeURL: 'https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription',
      Token: 'token-1',
    });

    expect(asked).toEqual(['https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription']);
  });

  it('never throws when Amazon refuses the link', async () => {
    watchFetch({ ok: false, status: 403 });
    const alerts = new AlertsService();

    await expect(
      alerts.receive({ ...BASE, Type: 'SubscriptionConfirmation', SubscribeURL: 'https://x.test' }),
    ).resolves.toBeUndefined();
  });

  it('never throws when the link cannot be reached', async () => {
    watchFetch(new Error('network down'));
    const alerts = new AlertsService();

    await expect(
      alerts.receive({ ...BASE, Type: 'SubscriptionConfirmation', SubscribeURL: 'https://x.test' }),
    ).resolves.toBeUndefined();
  });

  it('does nothing at all when there is no link to open', async () => {
    const asked = watchFetch({ ok: true });
    const alerts = new AlertsService();

    await alerts.receive({ ...BASE, Type: 'SubscriptionConfirmation' });

    expect(asked).toEqual([]);
  });
});

describe('the other two kinds', () => {
  it('takes a notification without fetching anything', async () => {
    const asked = watchFetch({ ok: true });
    const alerts = new AlertsService();

    await expect(alerts.receive(BASE)).resolves.toBeUndefined();
    expect(asked).toEqual([]);
  });

  it('takes an unsubscribe confirmation', async () => {
    const asked = watchFetch({ ok: true });
    const alerts = new AlertsService();

    await expect(
      alerts.receive({ ...BASE, Type: 'UnsubscribeConfirmation' }),
    ).resolves.toBeUndefined();
    expect(asked).toEqual([]);
  });
});
