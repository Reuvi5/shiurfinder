// Sending browser notifications (FR-15): to every browser someone has, and
// telling the caller which ones have gone so their rows can be removed.

import { Logger } from '@nestjs/common';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BrowserSubscription, PushMessage, SendPush } from '../push';
import { choosePusher, pushIsSetUp, pushPublicKey } from '../push';
import { PushService } from '../push.service';

const VAPID = {
  VAPID_SUBJECT: 'mailto:a@example.com',
  VAPID_PUBLIC_KEY: 'test-public',
  VAPID_PRIVATE_KEY: 'test-private',
};

const LAPTOP: BrowserSubscription = {
  endpoint: 'https://push.test/laptop',
  p256dh: 'k',
  auth: 's',
};
const PHONE: BrowserSubscription = { endpoint: 'https://push.test/phone', p256dh: 'k', auth: 's' };

const MESSAGE: PushMessage = { title: 'Starting soon', body: 'In 25 minutes.', url: '/shiur/1' };

beforeAll(() => {
  Logger.overrideLogger(false);
});

describe('Web Push, the console, or nowhere', () => {
  it('needs all three settings', () => {
    expect(pushIsSetUp(VAPID)).toBe(true);
    for (const name of Object.keys(VAPID)) {
      expect(pushIsSetUp({ ...VAPID, [name]: '' })).toBe(false);
      expect(pushIsSetUp({ ...VAPID, [name]: undefined })).toBe(false);
    }
  });

  it('offers the public key only when it is set up', () => {
    expect(pushPublicKey(VAPID)).toBe('test-public');
    expect(pushPublicKey({})).toBeNull();
  });

  it('sends nothing in tests, even with keys', () => {
    expect(choosePusher({ ...VAPID, NODE_ENV: 'test' })).toBeNull();
  });

  it('has a pusher outside tests, with or without keys', () => {
    expect(choosePusher({})).not.toBeNull();
  });
});

describe('the service', () => {
  it("says it isn't available without a key", () => {
    expect(new PushService(null, null).isAvailable).toBe(false);
    expect(new PushService(null, 'a-key').isAvailable).toBe(true);
  });

  it('keeps notifications in a list when there is no sender', async () => {
    const push = new PushService(null, null);

    expect(await push.send([LAPTOP, PHONE], MESSAGE)).toEqual([]);
    expect(push.sent.map((p) => p.endpoint)).toEqual([LAPTOP.endpoint, PHONE.endpoint]);
  });

  it('does nothing for someone with no browser', async () => {
    const push = new PushService(null, null);

    expect(await push.send([], MESSAGE)).toEqual([]);
    expect(push.sent).toEqual([]);
  });

  it('sends to every browser they have', async () => {
    const reached: string[] = [];
    const deliver: SendPush = async (to) => {
      reached.push(to.endpoint);
      return 'sent';
    };

    expect(await new PushService(deliver, 'k').send([LAPTOP, PHONE], MESSAGE)).toEqual([]);
    expect(reached.sort()).toEqual([LAPTOP.endpoint, PHONE.endpoint].sort());
  });

  // A browser that unsubscribed would otherwise be tried on every alert.
  it('reports the ones that have gone, so their rows can be deleted', async () => {
    const deliver: SendPush = async (to) => (to.endpoint === PHONE.endpoint ? 'gone' : 'sent');

    expect(await new PushService(deliver, 'k').send([LAPTOP, PHONE], MESSAGE)).toEqual([
      PHONE.endpoint,
    ]);
  });

  it('one browser failing never stops the others, and never throws', async () => {
    const reached: string[] = [];
    const deliver: SendPush = async (to) => {
      if (to.endpoint === LAPTOP.endpoint) throw new Error('push service is down');
      reached.push(to.endpoint);
      return 'sent';
    };

    expect(await new PushService(deliver, 'k').send([LAPTOP, PHONE], MESSAGE)).toEqual([]);
    expect(reached).toEqual([PHONE.endpoint]);
  });
});
