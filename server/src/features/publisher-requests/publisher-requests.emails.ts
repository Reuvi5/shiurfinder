// What the moderators' email says when someone asks to become a publisher
// (FR-17). Sent through EmailService (core/email/email.service.ts).

import { writeEmail, type OutgoingEmail } from '../../core/email/email';
import type { PublisherRequestInput } from './publisher-requests.validation';

/** "New shul waiting for approval", to one moderator, with a link to the moderator page. */
export function newRequestMessage(
  to: string,
  request: PublisherRequestInput,
  requestedBy: { name: string | null; email: string },
  siteUrl: string,
): OutgoingEmail {
  const what = request.type === 'SHUL' ? 'shul' : 'maggid shiur';
  const who = requestedBy.name ? `${requestedBy.name} (${requestedBy.email})` : requestedBy.email;
  return writeEmail(
    to,
    `New ${what} waiting for approval: ${request.name}`,
    [
      `${who} asked to add "${request.name}" as a ${what} on ShiurFinder.`,
      `Contact to check it with: ${request.contact}`,
      'Nothing they post shows up until a moderator approves it.',
    ],
    { label: 'Open the moderator page', url: `${siteUrl}/moderator` },
  );
}
