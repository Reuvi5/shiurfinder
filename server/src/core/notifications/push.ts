// Browser notifications (FR-15). The other way an alert reaches someone: the
// design document sends one of these when they've allowed it, and falls back
// to an email through their SNS topic when they haven't.
//
// Web Push is built into browsers and costs nothing, which is why the design
// document chose it over Firebase or OneSignal. A browser is only reachable
// while it has a subscription, which it gives us once and can throw away at
// any time, so "gone" below is normal rather than an error.
//
// VAPID is how a browser's push service knows the notification is from us.
// The keys are ours, made once: `npx web-push generate-vapid-keys`.

import { Logger } from '@nestjs/common';
import { sendNotification, setVapidDetails, WebPushError } from 'web-push';

/** One browser, as it subscribed (the PushSubscription table). */
export interface BrowserSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** What the notification shows, and where clicking it goes. */
export interface PushMessage {
  title: string;
  body: string;
  /** A path on our site, e.g. "/shiur/occ-1". */
  url?: string;
}

/**
 * Sends one notification. "gone" means that browser unsubscribed, so its row
 * should be removed; anything else that fails throws.
 */
export type SendPush = (to: BrowserSubscription, message: PushMessage) => Promise<'sent' | 'gone'>;

/** The browser's push service says this when a subscription no longer exists. */
const SUBSCRIPTION_GONE = [404, 410];

/** Sends through the browser's own push service. */
export function webPushSender(subject: string, publicKey: string, privateKey: string): SendPush {
  setVapidDetails(subject, publicKey, privateKey);
  return async (to, message) => {
    try {
      await sendNotification(
        { endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } },
        JSON.stringify(message),
      );
      return 'sent';
    } catch (error) {
      if (error instanceof WebPushError && SUBSCRIPTION_GONE.includes(error.statusCode)) {
        return 'gone';
      }
      throw error;
    }
  };
}

/** Prints each notification in the server console instead of sending it. */
export function consolePusher(logger = new Logger('Alerts')): SendPush {
  return async (to, message) => {
    logger.log(
      `Notification (no VAPID keys) to ${to.endpoint}: ${message.title} — ${message.body}`,
    );
    return 'sent';
  };
}

/** The three VAPID settings in .env. All three, or notifications stay in the console. */
const PUSH_SETTINGS = ['VAPID_SUBJECT', 'VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'] as const;

/** True when all three are set. Half set up counts as not set up. */
export function pushIsSetUp(env: NodeJS.ProcessEnv): boolean {
  return PUSH_SETTINGS.every((name) => env[name]);
}

/**
 * The public key the browser needs to subscribe, or null when Web Push isn't
 * set up. The website asks for this before offering to turn notifications on.
 */
export function pushPublicKey(env: NodeJS.ProcessEnv = process.env): string | null {
  return pushIsSetUp(env) ? (env.VAPID_PUBLIC_KEY ?? null) : null;
}

/**
 * How notifications leave the server: Web Push when the keys are set,
 * otherwise the console. Null in tests, so a test never reaches a real
 * browser even with keys in .env.
 */
export function choosePusher(env: NodeJS.ProcessEnv = process.env): SendPush | null {
  if (env.NODE_ENV === 'test') return null;
  if (pushIsSetUp(env)) {
    return webPushSender(env.VAPID_SUBJECT!, env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  }
  return consolePusher();
}
