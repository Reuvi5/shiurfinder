// What the invitation email says (FR-18). Sent through EmailService
// (core/email/email.service.ts).

import type { PublisherType } from '@shiurfinder/shared';
import { writeEmail, type OutgoingEmail } from '../../core/email/email';
import { INVITE_DAYS } from './team.constants';

/** "Join <shul>'s team", with the link to the /join page. */
export function inviteMessage(
  to: string,
  publisher: { name: string; type: PublisherType },
  invitedBy: string | null,
  joinUrl: string,
): OutgoingEmail {
  const who = invitedBy ?? 'Someone';
  const what = publisher.type === 'SHUL' ? 'shul' : 'maggid shiur';
  return writeEmail(
    to,
    `Join ${publisher.name} on ShiurFinder`,
    [
      `${who} invited you to help post shiurim for ${publisher.name} (a ${what}) on ShiurFinder.`,
      `Open the link below and sign in, or make an account, with this email (${to}). It works for ${INVITE_DAYS} days.`,
      "If you don't know them, you can ignore this email.",
    ],
    { label: 'Join the team', url: joinUrl },
  );
}
