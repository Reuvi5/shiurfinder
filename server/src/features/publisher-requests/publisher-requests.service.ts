// The logic behind asking to become a publisher (FR-17). No SQL here.
//
// The request is saved as an unapproved publisher with the user as its admin
// (TeamMember ADMIN), so they can already set up their team and post. Nothing
// shows to the public until a moderator approves it (FR-23, NFR-4), and every
// moderator gets an email about it.

import { BadRequestException, Injectable } from '@nestjs/common';
import type { PublisherRequestResult } from '@shiurfinder/shared';
import { webOrigins } from '../../core/config/web-origins';
import { EmailService } from '../../core/email/email.service';
import { MAX_PENDING_REQUESTS } from './publisher-requests.constants';
import { newRequestMessage } from './publisher-requests.emails';
import { PublisherRequestsQueries } from './publisher-requests.queries';
import type { PublisherRequestInput } from './publisher-requests.validation';

@Injectable()
export class PublisherRequestsService {
  constructor(
    private readonly queries: PublisherRequestsQueries,
    private readonly emails: EmailService,
  ) {}

  /** Saves the request and lets the moderators know. */
  async request(userId: string, input: PublisherRequestInput): Promise<PublisherRequestResult> {
    if ((await this.queries.countPending(userId)) >= MAX_PENDING_REQUESTS) {
      throw new BadRequestException({
        code: 'TOO_MANY_PENDING',
        message: `You already have ${MAX_PENDING_REQUESTS} requests waiting. Wait for a moderator to answer them.`,
      });
    }

    const publisherId = await this.queries.create(userId, input);

    const [requestedBy, moderators] = await Promise.all([
      this.queries.findUser(userId),
      this.queries.moderatorEmails(),
    ]);
    await this.emails.sendAll(
      moderators.map((to) => newRequestMessage(to, input, requestedBy, webOrigins()[0])),
    );

    return { publisherId };
  }
}
