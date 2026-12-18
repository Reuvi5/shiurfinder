// Checking that a message on /sns/events really came from Amazon.
//
// The route has no login: Amazon can't sign in, so anyone who finds the URL
// can post to it. What keeps them out is Amazon's signature, which only
// Amazon can produce. Without this check, a stranger could post "shiur
// cancelled" and we would email everyone who saved it.
//
// Amazon's own description of the steps:
// https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html

import { createVerify } from 'node:crypto';

/** The three kinds of message Amazon posts to us. */
export type SnsMessageType =
  'SubscriptionConfirmation' | 'Notification' | 'UnsubscribeConfirmation';

/** One message as Amazon sends it. Only the fields we read are named. */
export interface SnsMessage {
  Type: SnsMessageType;
  MessageId: string;
  TopicArn: string;
  Message: string;
  Timestamp: string;
  Signature: string;
  SignatureVersion: string;
  SigningCertURL: string;
  Subject?: string;
  /** Confirmations only: opening this tells Amazon we accept the subscription. */
  SubscribeURL?: string;
  Token?: string;
}

/**
 * The fields that go into the signature, in this order. Amazon signs these and
 * nothing else, so a field left out here is a field an attacker may change
 * freely.
 */
const SIGNED_FIELDS: Record<'notification' | 'confirmation', (keyof SnsMessage)[]> = {
  notification: ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type'],
  confirmation: ['Message', 'MessageId', 'SubscribeURL', 'Timestamp', 'Token', 'TopicArn', 'Type'],
};

/**
 * Where a real certificate lives. Checked before we fetch it: without this,
 * a forged message could name a server of its own, hand us its own
 * certificate, and every signature it made would look right.
 */
const SIGNING_HOST = /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/;

/** True if this URL is one of Amazon's own, over HTTPS. */
export function isAmazonCertUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && SIGNING_HOST.test(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * The exact text Amazon signed: each field's name and value, each on its own
 * line. A field that isn't there is skipped, which is why a Notification
 * without a Subject still checks out.
 */
export function canonicalString(message: SnsMessage): string {
  const fields =
    message.Type === 'Notification' ? SIGNED_FIELDS.notification : SIGNED_FIELDS.confirmation;
  let text = '';
  for (const field of fields) {
    const value = message[field];
    if (value === undefined || value === null) continue;
    text += `${field}\n${String(value)}\n`;
  }
  return text;
}

/** Version 1 signs with SHA1, version 2 with SHA256. Anything else we refuse. */
function algorithmFor(version: string): 'RSA-SHA1' | 'RSA-SHA256' | null {
  if (version === '1') return 'RSA-SHA1';
  if (version === '2') return 'RSA-SHA256';
  return null;
}

/** Fetches a signing certificate as PEM text. Separate so tests can supply their own. */
export type GetCertificate = (url: string) => Promise<string>;

/**
 * True only if this message really came from Amazon.
 *
 * Every reason to say no is treated the same way, on purpose: a caller that
 * learned *why* a message was refused could be used to work out what a valid
 * one looks like.
 */
export async function isFromAmazon(
  message: SnsMessage,
  getCertificate: GetCertificate,
): Promise<boolean> {
  const algorithm = algorithmFor(message.SignatureVersion);
  if (!algorithm) return false;
  if (!message.Signature || !isAmazonCertUrl(message.SigningCertURL)) return false;
  try {
    const certificate = await getCertificate(message.SigningCertURL);
    return createVerify(algorithm)
      .update(canonicalString(message), 'utf8')
      .verify(certificate, message.Signature, 'base64');
  } catch {
    return false;
  }
}

/**
 * Downloads a certificate, keeping each one after the first time. Amazon
 * changes them rarely, and without this every alert would fetch one again.
 */
export function certificateFetcher(): GetCertificate {
  const seen = new Map<string, Promise<string>>();
  return (url) => {
    const kept = seen.get(url);
    if (kept) return kept;
    const downloading = fetch(url).then((response) => {
      if (!response.ok) throw new Error(`Amazon's certificate came back ${response.status}`);
      return response.text();
    });
    // A failed download isn't kept, so the next alert tries again.
    downloading.catch(() => seen.delete(url));
    seen.set(url, downloading);
    return downloading;
  };
}
