// The shared email pieces: writing an email safely, choosing how it leaves
// the server, and that a failed send never breaks the request. Nothing is
// really sent.

import { Logger } from '@nestjs/common';
import { beforeAll, describe, expect, it } from 'vitest';
import { chooseSender, sesIsSetUp, writeEmail } from '../email';
import { EmailService } from '../email.service';

/** All four SES settings, with made-up values. */
const SES = {
  SES_FROM_EMAIL: 'ShiurFinder <no-reply@example.com>',
  AWS_REGION: 'us-east-1',
  AWS_ACCESS_KEY_ID: 'test-key-id',
  AWS_SECRET_ACCESS_KEY: 'test-secret',
};

beforeAll(() => {
  // The failed-send test logs an error on purpose; keep the output clean.
  Logger.overrideLogger(false);
});

describe('writing an email', () => {
  it('puts the button in the text and as a link', () => {
    const message = writeEmail('a@example.com', 'Hi', ['One.', 'Two.'], {
      label: 'Open',
      url: 'http://x.test/a?b=1&c=2',
    });

    expect(message.text).toBe('One.\n\nTwo.\n\nOpen: http://x.test/a?b=1&c=2');
    expect(message.html).toContain('href="http://x.test/a?b=1&amp;c=2"');
  });

  it('works with no button', () => {
    const message = writeEmail('a@example.com', 'Hi', ['Only a line.']);
    expect(message.text).toBe('Only a line.');
    expect(message.html).toBe('<p>Only a line.</p>');
  });

  it("a name someone typed can't add HTML", () => {
    const message = writeEmail('a@example.com', 'Hi', ['Shul <script>alert(1)</script>']);
    expect(message.html).not.toContain('<script>');
    expect(message.html).toContain('&lt;script&gt;');
  });
});

describe('SES, the console, or nowhere', () => {
  it('uses SES only with all four settings', () => {
    expect(sesIsSetUp(SES)).toBe(true);
    for (const name of Object.keys(SES)) {
      expect(sesIsSetUp({ ...SES, [name]: '' })).toBe(false);
      expect(sesIsSetUp({ ...SES, [name]: undefined })).toBe(false);
    }
  });

  it('sends nothing in tests, even with SES set up', () => {
    expect(chooseSender({ ...SES, NODE_ENV: 'test' })).toBeNull();
  });

  it('has a sender outside tests, with or without SES', () => {
    expect(chooseSender({ ...SES, NODE_ENV: 'production' })).toBeTypeOf('function');
    expect(chooseSender({ NODE_ENV: 'development' })).toBeTypeOf('function');
  });
});

describe('EmailService', () => {
  const message = writeEmail('a@example.com', 'Hi', ['A line.']);

  it('keeps emails in `sent` when there is no sender (tests)', async () => {
    const emails = new EmailService(null);
    await emails.sendAll([message, { ...message, to: 'b@example.com' }]);
    expect(emails.sent.map((m) => m.to)).toEqual(['a@example.com', 'b@example.com']);
  });

  it('hands each email to the sender', async () => {
    const delivered: string[] = [];
    const emails = new EmailService(async (m) => {
      delivered.push(m.to);
    });
    await emails.send(message);
    expect(delivered).toEqual(['a@example.com']);
    expect(emails.sent).toEqual([]);
  });

  it("doesn't throw when SES is down, and still sends the rest", async () => {
    const delivered: string[] = [];
    const emails = new EmailService(async (m) => {
      if (m.to === 'a@example.com') throw new Error('SES is down');
      delivered.push(m.to);
    });

    await expect(
      emails.sendAll([message, { ...message, to: 'b@example.com' }]),
    ).resolves.toBeUndefined();
    expect(delivered).toEqual(['b@example.com']);
  });
});
