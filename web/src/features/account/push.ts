// Turning browser notifications on and off (FR-15).
//
// Separate from account.api.ts because most of this isn't a call to our
// server: it's the browser's own Push API, which only works over HTTPS (or
// localhost) and only after the person allows it.
//
// What happens when it's turned on:
//   1. register /sw.js, the worker the browser wakes for a notification
//   2. ask the person (the browser shows its own prompt)
//   3. subscribe with the server's public key
//   4. send the subscription to us, so an alert can reach this browser

import type { NewPushSubscription, PushKey } from '@shiurfinder/shared';
import { del, get, put } from '../../core/api';

/** Where things stand for this browser. */
export type PushState =
  /** This browser has no Push API, e.g. iOS Safari outside a saved web app. */
  | 'unsupported'
  /** We have no VAPID keys, so nothing can be offered. */
  | 'unavailable'
  /** The person said no. Only they can undo that, in the browser's settings. */
  | 'blocked'
  | 'off'
  | 'on';

/** True if this browser can receive notifications at all. */
export function isSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** The server's public key, or null when Web Push isn't set up there. */
export async function publicKey(): Promise<string | null> {
  const { publicKey } = await get<PushKey>('/push/key');
  return publicKey;
}

/** Where this browser stands, without asking the person anything. */
export async function currentState(key: string | null): Promise<PushState> {
  if (!isSupported()) return 'unsupported';
  if (!key) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  const subscription = await existingSubscription();
  return subscription ? 'on' : 'off';
}

/**
 * Asks the person, subscribes, and tells the server. Returns where things
 * ended up, so the page can say "you said no" rather than appearing to fail.
 */
export async function turnOn(key: string): Promise<PushState> {
  if (!isSupported()) return 'unsupported';

  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  if ((await Notification.requestPermission()) !== 'granted') return 'blocked';

  const subscription = await registration.pushManager.subscribe({
    // Required by every browser: a notification must always be shown.
    userVisibleOnly: true,
    applicationServerKey: keyToBytes(key),
  });

  await put<void>('/push/subscriptions', toServer(subscription));
  return 'on';
}

/** Unsubscribes this browser and forgets it on the server. */
export async function turnOff(): Promise<PushState> {
  const subscription = await existingSubscription();
  if (!subscription) return 'off';
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await del<void>('/push/subscriptions', { endpoint });
  return 'off';
}

// ------------- the browser's own bits

/** This browser's subscription, if it has one. */
async function existingSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The browser's subscription in the shape our server stores. */
function toServer(subscription: PushSubscription): NewPushSubscription {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    p256dh: json.keys?.p256dh ?? '',
    auth: json.keys?.auth ?? '',
  };
}

/**
 * The VAPID key as bytes. The server sends it base64url, which is base64 with
 * two characters swapped and the padding left off; subscribe() wants the
 * bytes themselves.
 */
function keyToBytes(key: string): BufferSource {
  const padded = key.padEnd(key.length + ((4 - (key.length % 4)) % 4), '=');
  const binary = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  // Built on its own ArrayBuffer: subscribe() won't take a view onto a shared one.
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return buffer;
}
