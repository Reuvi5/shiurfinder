// What the emails say when a moderator answers a publisher request (FR-17,
// Output: "an approval or rejection email"). Sent to the publisher's admins
// through EmailService (core/email/email.service.ts).

import type { PublisherType } from '@shiurfinder/shared';
import { writeEmail, type OutgoingEmail } from '../../core/email/email';

/** "shul" or "maggid shiur", for the emails' sentences. */
function kind(type: PublisherType): string {
  return type === 'SHUL' ? 'shul' : 'maggid shiur';
}

/** "Approved": their shiurim are public now, with a link to post more. */
export function approvedMessage(
  to: string,
  publisher: { name: string; type: PublisherType },
  siteUrl: string,
): OutgoingEmail {
  return writeEmail(
    to,
    `${publisher.name} is approved on ShiurFinder`,
    [
      `A moderator approved ${publisher.name} as a ${kind(publisher.type)} on ShiurFinder.`,
      'Its shiurim now show on the map. You can post more and invite your team from the portal.',
    ],
    { label: 'Open the portal', url: `${siteUrl}/portal` },
  );
}

/** "Not approved", with the moderator's reason if they gave one. */
export function rejectedMessage(
  to: string,
  publisher: { name: string; type: PublisherType },
  reason: string | undefined,
  siteUrl: string,
): OutgoingEmail {
  return writeEmail(
    to,
    `${publisher.name} wasn't approved on ShiurFinder`,
    [
      `A moderator couldn't approve ${publisher.name} as a ${kind(publisher.type)} on ShiurFinder, so the request and anything posted for it were removed.`,
      ...(reason ? [`Reason: ${reason}`] : []),
      'If something was missing, you can ask again.',
    ],
    { label: 'Ask again', url: `${siteUrl}/become-publisher` },
  );
}
