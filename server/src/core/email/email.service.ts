// Sends the app's emails: publisher requests and approvals (FR-17, FR-23)
// and team invitations (FR-18). Any feature can use it:
//
//   constructor(private readonly emails: EmailService) {}
//   await this.emails.send(writeEmail(to, 'Subject', ['A line.']));
//
// Login's own emails (core/auth/auth.email.ts) are sent by Better Auth.
// They share the SES setup in email.ts but not this service.

import { Logger } from '@nestjs/common';
import type { OutgoingEmail, SendEmail } from './email';

export class EmailService {
  private readonly logger = new Logger('Emails');

  /**
   * Every email "sent" when there's no sender, i.e. in tests. A test reads
   * the link from here, e.g. the invitation's token.
   */
  readonly sent: OutgoingEmail[] = [];

  /** `deliver` is SES or the console (chooseSender in email.ts), or null to keep emails in `sent`. */
  constructor(private readonly deliver: SendEmail | null) {}

  /**
   * Sends one email. Never throws: a failure is logged and the request carries
   * on, so approving a shul still works with SES down (design doc: the app
   * keeps working when a service fails).
   */
  async send(message: OutgoingEmail): Promise<void> {
    if (!this.deliver) {
      this.sent.push(message);
      return;
    }
    try {
      await this.deliver(message);
    } catch (error) {
      // Never the email's body: it can hold a link that lets someone in.
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Couldn't send "${message.subject}" to ${message.to}: ${reason}`);
    }
  }

  /** Sends each one, all at once. One failing doesn't stop the others. */
  async sendAll(messages: OutgoingEmail[]): Promise<void> {
    await Promise.all(messages.map((message) => this.send(message)));
  }
}
