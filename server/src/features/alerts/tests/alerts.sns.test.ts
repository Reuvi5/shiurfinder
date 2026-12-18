// The check that keeps strangers off /sns/events (FR-15).
//
// The route has no login, so these tests matter: if a forged message passed,
// anyone could make the server email every user who saved a shiur.
//
// Amazon's real certificate isn't used. A key pair is made here and its public
// half is handed back in place of one, which is enough: verify() reads a
// public key from a PEM whether or not it is wrapped in a certificate.

import { createSign, generateKeyPairSync } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalString, isAmazonCertUrl, isFromAmazon, type SnsMessage } from '../alerts.sns';

const CERT_URL = 'https://sns.us-east-1.amazonaws.com/SimpleNotificationService-abc123.pem';

let publicKey = '';
let privateKey = '';

beforeAll(() => {
  const pair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  publicKey = pair.publicKey;
  privateKey = pair.privateKey;
});

/** Hands back our own public key, as if it were Amazon's certificate. */
const ourKey = async () => publicKey;

/** A message with a real signature over its own fields. */
function signed(message: Omit<SnsMessage, 'Signature'>): SnsMessage {
  const algorithm = message.SignatureVersion === '1' ? 'RSA-SHA1' : 'RSA-SHA256';
  const unsigned = { ...message, Signature: '' } as SnsMessage;
  const Signature = createSign(algorithm)
    .update(canonicalString(unsigned), 'utf8')
    .sign(privateKey, 'base64');
  return { ...unsigned, Signature };
}

const NOTIFICATION: Omit<SnsMessage, 'Signature'> = {
  Type: 'Notification',
  MessageId: 'id-1',
  TopicArn: 'arn:aws:sns:us-east-1:1:shiurfinder-events',
  Subject: 'Cancelled tonight',
  Message: '{"kind":"cancelled","occurrenceId":"occ-1"}',
  Timestamp: '2026-12-18T15:00:00.000Z',
  SignatureVersion: '2',
  SigningCertURL: CERT_URL,
};

const CONFIRMATION: Omit<SnsMessage, 'Signature'> = {
  Type: 'SubscriptionConfirmation',
  MessageId: 'id-2',
  TopicArn: 'arn:aws:sns:us-east-1:1:shiurfinder-events',
  Message: 'You have chosen to subscribe to the topic.',
  SubscribeURL: 'https://sns.us-east-1.amazonaws.com/?Action=ConfirmSubscription',
  Token: 'token-1',
  Timestamp: '2026-12-18T15:00:00.000Z',
  SignatureVersion: '2',
  SigningCertURL: CERT_URL,
};

describe('where a certificate may come from', () => {
  it('accepts Amazon over HTTPS', () => {
    expect(isAmazonCertUrl(CERT_URL)).toBe(true);
    expect(isAmazonCertUrl('https://sns.eu-west-2.amazonaws.com/a.pem')).toBe(true);
  });

  it('refuses anywhere else, however much it looks like Amazon', () => {
    expect(isAmazonCertUrl('http://sns.us-east-1.amazonaws.com/a.pem')).toBe(false);
    expect(isAmazonCertUrl('https://sns.us-east-1.amazonaws.com.evil.test/a.pem')).toBe(false);
    expect(isAmazonCertUrl('https://evil.test/sns.us-east-1.amazonaws.com/a.pem')).toBe(false);
    expect(isAmazonCertUrl('https://amazonaws.com/a.pem')).toBe(false);
    expect(isAmazonCertUrl('not a url')).toBe(false);
  });
});

describe('the text Amazon signed', () => {
  it('uses the notification fields, in order', () => {
    expect(canonicalString({ ...NOTIFICATION, Signature: '' })).toBe(
      'Message\n{"kind":"cancelled","occurrenceId":"occ-1"}\n' +
        'MessageId\nid-1\n' +
        'Subject\nCancelled tonight\n' +
        'Timestamp\n2026-12-18T15:00:00.000Z\n' +
        'TopicArn\narn:aws:sns:us-east-1:1:shiurfinder-events\n' +
        'Type\nNotification\n',
    );
  });

  it('skips a Subject that is not there', () => {
    const { Subject: _dropped, ...withoutSubject } = NOTIFICATION;
    expect(canonicalString({ ...withoutSubject, Signature: '' })).not.toContain('Subject');
  });

  it('uses SubscribeURL and Token for a confirmation', () => {
    const text = canonicalString({ ...CONFIRMATION, Signature: '' });
    expect(text).toContain('SubscribeURL\n');
    expect(text).toContain('Token\ntoken-1\n');
  });
});

describe('is it really from Amazon', () => {
  it('accepts a properly signed notification', async () => {
    expect(await isFromAmazon(signed(NOTIFICATION), ourKey)).toBe(true);
  });

  it('accepts a properly signed confirmation', async () => {
    expect(await isFromAmazon(signed(CONFIRMATION), ourKey)).toBe(true);
  });

  it('accepts the older SHA1 signatures', async () => {
    expect(await isFromAmazon(signed({ ...NOTIFICATION, SignatureVersion: '1' }), ourKey)).toBe(
      true,
    );
  });

  it('refuses a message whose body was changed after signing', async () => {
    const message = signed(NOTIFICATION);
    message.Message = '{"kind":"cancelled","occurrenceId":"every-single-one"}';

    expect(await isFromAmazon(message, ourKey)).toBe(false);
  });

  it('refuses a changed Subject, which is signed too', async () => {
    const message = signed(NOTIFICATION);
    message.Subject = 'Everything is cancelled';

    expect(await isFromAmazon(message, ourKey)).toBe(false);
  });

  it('refuses a made-up signature', async () => {
    expect(await isFromAmazon({ ...NOTIFICATION, Signature: 'bm90LWEtc2ln' }, ourKey)).toBe(false);
  });

  it('refuses an empty signature', async () => {
    expect(await isFromAmazon({ ...NOTIFICATION, Signature: '' }, ourKey)).toBe(false);
  });

  it('refuses a signature version we do not know', async () => {
    expect(await isFromAmazon(signed({ ...NOTIFICATION, SignatureVersion: '9' }), ourKey)).toBe(
      false,
    );
  });

  it("never fetches a certificate from somewhere that isn't Amazon", async () => {
    let asked = false;
    const watched = async () => {
      asked = true;
      return publicKey;
    };
    const message = signed({ ...NOTIFICATION, SigningCertURL: 'https://evil.test/a.pem' });

    expect(await isFromAmazon(message, watched)).toBe(false);
    expect(asked).toBe(false);
  });

  it('refuses when the certificate cannot be fetched', async () => {
    const broken = () => Promise.reject(new Error('404'));
    expect(await isFromAmazon(signed(NOTIFICATION), broken)).toBe(false);
  });
});
