// Sends the app's alerts and reminders (FR-15). Any feature can use it:
//
//   constructor(private readonly alerts: NotificationsService) {}
//   await this.alerts.send(writeAlert(user.snsTopicArn, 'Cancelled tonight', ['...']));
//
// A user only has a topic once they have turned alerts on and confirmed
// Amazon's email, so `user.snsTopicArn` may be null: `sendAll` skips those.

import { Logger } from '@nestjs/common';
import type { Notifier, OutgoingAlert } from './notifications';
import { topicNameFor } from './notifications';

export class NotificationsService {
  private readonly logger = new Logger('Alerts');

  /** Every alert "sent" when there is no notifier, i.e. in tests. */
  readonly sent: OutgoingAlert[] = [];

  /** Every topic "made" in tests, so a test can check a user was subscribed. */
  readonly topics: { name: string; email: string }[] = [];

  /** `sns` is SNS or the console (chooseNotifier), or null to keep alerts in `sent`. */
  constructor(private readonly sns: Notifier | null) {}

  /**
   * Makes this user's own topic and subscribes their email. Returns the ARN to
   * store on the user, or null if Amazon refused.
   *
   * Null rather than throwing, because this runs while someone is saving their
   * account settings: a failure here should leave alerts off, not lose the
   * rest of what they changed.
   */
  async createTopicFor(userId: string, email: string): Promise<string | null> {
    const name = topicNameFor(userId);
    if (!this.sns) {
      this.topics.push({ name, email });
      return `arn:aws:sns:test:000000000000:${name}`;
    }
    try {
      return await this.sns.createTopic(name, email);
    } catch (error) {
      this.logger.error(`Couldn't make an alert topic for ${userId}: ${reasonFor(error)}`);
      return null;
    }
  }

  /**
   * Sends one alert. Never throws: a failure is logged and the request carries
   * on, so cancelling a shiur still works with SNS down (design doc: the app
   * keeps working when a service fails).
   */
  async send(alert: OutgoingAlert): Promise<void> {
    if (!this.sns) {
      this.sent.push(alert);
      return;
    }
    try {
      await this.sns.publish(alert);
    } catch (error) {
      // Never the body: it can name a user's saved shiurim (NFR-5).
      this.logger.error(`Couldn't send "${alert.subject}": ${reasonFor(error)}`);
    }
  }

  /** Sends each one, all at once. One failing doesn't stop the others. */
  async sendAll(alerts: OutgoingAlert[]): Promise<void> {
    await Promise.all(alerts.map((alert) => this.send(alert)));
  }

  /**
   * Removes a user's topic when their account goes (FR-4). Never throws: the
   * account must still be deleted even if Amazon is down. A topic left behind
   * sends nothing, because the user row it belonged to is gone.
   */
  async removeTopic(topicArn: string): Promise<void> {
    if (!this.sns) return;
    try {
      await this.sns.deleteTopic(topicArn);
    } catch (error) {
      this.logger.error(`Couldn't remove an alert topic: ${reasonFor(error)}`);
    }
  }
}

/** The message from whatever was thrown, for the log. */
function reasonFor(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
