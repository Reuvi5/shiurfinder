// Types for browser notifications (FR-15).
//
// A browser subscribes with its own push service and hands us the result:
// an address to send to, and two keys that let only that browser read what
// we send. We keep those so an alert can reach it later.

/** GET /push/key. `publicKey` is null when Web Push isn't set up on the server. */
export interface PushKey {
  publicKey: string | null;
}

/** PUT /push/subscriptions body: what the browser gave us. Needs sign-in. */
export interface NewPushSubscription {
  /** Where that browser's push service receives notifications. */
  endpoint: string;
  /** The browser's public key, for encrypting what we send. */
  p256dh: string;
  /** A shared secret, from the same subscription. */
  auth: string;
}

/** What a notification shows, and where clicking it goes. */
export interface PushPayload {
  title: string;
  body: string;
  /** A path on our site, e.g. "/shiur/occ-1". */
  url?: string;
}
