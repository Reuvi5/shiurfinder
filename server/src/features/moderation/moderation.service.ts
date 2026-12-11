// The logic behind the moderator page (FR-23): approving or rejecting
// publisher requests (FR-17). No SQL here.
//
// Only moderators (User.isModerator) may use it; everyone else gets 403
// (NFR-4). Approving makes the publisher's shiurim public right away, since
// every public query checks Publisher.approved. Rejecting removes the request
// (the team chose this over keeping it as "rejected"): the email is the record.
// Either way, the team's admins get an email.

import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { PendingPublisher } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { webOrigins } from '../../core/config/web-origins';
import { EmailService } from '../../core/email/email.service';
import { approvedMessage, rejectedMessage } from './moderation.emails';
import { ModerationQueries, type AnsweredRow } from './moderation.queries';
import type { RejectionInput } from './moderation.validation';

@Injectable()
export class ModerationService {
  constructor(
    private readonly queries: ModerationQueries,
    private readonly emails: EmailService,
  ) {}

  /** Every publisher waiting for a moderator, oldest first. */
  async pending(user: SignedInUser): Promise<PendingPublisher[]> {
    requireModerator(user);
    const rows = await this.queries.findPending();
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      name: row.name,
      address: row.address,
      contact: row.contact,
      bio: row.bio,
      requestedAt: row.createdAt.toISOString(),
      requestedBy: row.admins,
    }));
  }

  /** Approves it, and emails its admins. */
  async approve(user: SignedInUser, publisherId: string): Promise<void> {
    requireModerator(user);
    const done = found(await this.queries.approve(publisherId));
    await this.emails.sendAll(
      done.adminEmails.map((to) => approvedMessage(to, done, webOrigins()[0])),
    );
  }

  /** Removes the request, and emails its admins why. */
  async reject(user: SignedInUser, publisherId: string, input: RejectionInput): Promise<void> {
    requireModerator(user);
    const done = found(await this.queries.reject(publisherId));
    await this.emails.sendAll(
      done.adminEmails.map((to) => rejectedMessage(to, done, input.reason, webOrigins()[0])),
    );
  }
}

// ---------------------------------------------------------------- helpers

/** 403 for anyone but a moderator. */
function requireModerator(user: SignedInUser): void {
  if (!user.isModerator) {
    throw new ForbiddenException({
      code: 'NO_PERMISSION',
      message: "You don't have permission to do that.",
    });
  }
}

/**
 * 404 for a request that's missing or already answered, e.g. two moderators
 * pressing Approve at once: the second one is told, and no second email goes out.
 */
function found(row: AnsweredRow | null): AnsweredRow {
  if (!row) {
    throw new NotFoundException({
      code: 'REQUEST_NOT_FOUND',
      message: 'That request was already answered or no longer exists.',
    });
  }
  return row;
}
