// Sends browser notifications to a user's browsers (FR-15).
//
// Someone may have several: a laptop and a phone both subscribe, and both
// get the notification. Any that have been thrown away come back as endpoints
// to delete, because a dead subscription is tried on every alert otherwise.

import { Logger } from '@nestjs/common';
import type { BrowserSubscription, PushMessage, SendPush } from './push';

export class PushService {
  private readonly logger = new Logger('Alerts');

  /** Every notification "sent" when there's no sender, i.e. in tests. */
  readonly sent: { endpoint: string; message: PushMessage }[] = [];

  /**
   * `deliver` is Web Push or the console (choosePusher in push.ts), or null to
   * keep notifications in `sent`. `publicKey` is null when it isn't set up,
   * and the website then doesn't offer to turn notifications on.
   */
  constructor(
    private readonly deliver: SendPush | null,
    readonly publicKey: string | null,
  ) {}

  /** True when a browser could be subscribed at all. */
  get isAvailable(): boolean {
    return this.publicKey !== null;
  }

  /**
   * Sends to every one of this person's browsers. Never throws.
   *
   * Returns the endpoints that no longer exist, for the caller to delete.
   */
  async send(to: BrowserSubscription[], message: PushMessage): Promise<string[]> {
    if (to.length === 0) return [];
    if (!this.deliver) {
      this.sent.push(...to.map(({ endpoint }) => ({ endpoint, message })));
      return [];
    }
    const gone: string[] = [];
    await Promise.all(
      to.map(async (browser) => {
        try {
          if ((await this.deliver!(browser, message)) === 'gone') gone.push(browser.endpoint);
        } catch (error) {
          // Never the body: it can name a user's saved shiurim (NFR-5).
          const reason = error instanceof Error ? error.message : String(error);
          this.logger.error(`Couldn't send a notification: ${reason}`);
        }
      }),
    );
    return gone;
  }
}
