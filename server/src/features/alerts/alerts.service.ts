// What to do with a message Amazon posted to /sns/events (FR-15).
//
// The design document's publish/subscribe: a module that changes a shiur
// publishes an event to our topic and moves on, and this is where the event
// comes back to us a moment later. Amazon, not our server, carries it, so a
// publisher never waits for forty emails to go out.
//
// Nothing publishes an event yet: the events themselves arrive with FR-21
// (change or cancel). `handleEvent` is where they will be read.

import { Injectable, Logger } from '@nestjs/common';
import type { SnsMessage } from './alerts.sns';

@Injectable()
export class AlertsService {
  private readonly logger = new Logger('Alerts');

  /**
   * Accepts one message Amazon has already been shown to have sent.
   *
   * Never throws: Amazon reads our answer as "did it arrive", and retries
   * anything that wasn't a 2xx. A message we can't make sense of would come
   * back again and again, so it is logged and accepted.
   */
  async receive(message: SnsMessage): Promise<void> {
    switch (message.Type) {
      case 'SubscriptionConfirmation':
        await this.confirmSubscription(message);
        return;
      case 'Notification':
        await this.handleEvent(message);
        return;
      case 'UnsubscribeConfirmation':
        this.logger.log(`Unsubscribed from ${message.TopicArn}`);
        return;
    }
  }

  /**
   * Accepts a subscription by opening the link Amazon put in the message.
   * Until this runs, Amazon sends us nothing from that topic.
   */
  private async confirmSubscription(message: SnsMessage): Promise<void> {
    if (!message.SubscribeURL) {
      this.logger.error(`No SubscribeURL on a confirmation for ${message.TopicArn}`);
      return;
    }
    try {
      const response = await fetch(message.SubscribeURL);
      if (!response.ok) throw new Error(`Amazon answered ${response.status}`);
      this.logger.log(`Subscribed to ${message.TopicArn}`);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Couldn't subscribe to ${message.TopicArn}: ${reason}`);
    }
  }

  /**
   * One event about a shiur. Logged for now; FR-21 will publish real ones and
   * this will find who to tell, skip anyone who turned that alert off, and
   * send through NotificationsService.
   */
  private async handleEvent(message: SnsMessage): Promise<void> {
    this.logger.log(`Event from ${message.TopicArn}: ${message.Message}`);
  }
}
