// The parts every email shares: its shape, writing one (a few lines and a
// button), and how it leaves the server (Amazon SES, the console, or nowhere
// in tests).
//
// What each email says lives with the feature that sends it, e.g.
// core/auth/auth.email.ts (login) or features/team/team.emails.ts (FR-18).
// Features send through EmailService (email.service.ts), not these directly.

import { Logger } from '@nestjs/common';
import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';

/** One finished email, ready to send. */
export interface OutgoingEmail {
  to: string;
  subject: string;
  /** For mail apps that don't show HTML. Says the same as `html`. */
  text: string;
  html: string;
}

/** Hands one email to SES (or prints it). Throws if it couldn't be sent. */
export type SendEmail = (message: OutgoingEmail) => Promise<void>;

// ------------------------------------------------------------ writing

/** Makes text safe inside HTML, so a link or a name can't break out of its tag. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * An email of a few lines and at most one button. Every line is escaped, so
 * a shul named "<b>Beth</b>" shows as typed instead of turning bold.
 */
export function writeEmail(
  to: string,
  subject: string,
  lines: string[],
  button?: { label: string; url: string },
): OutgoingEmail {
  const text = [...lines, ...(button ? [`${button.label}: ${button.url}`] : [])].join('\n\n');
  const paragraphs = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  const link = button
    ? `<p><a href="${escapeHtml(button.url)}">${escapeHtml(button.label)}</a></p>`
    : '';
  return { to, subject, text, html: `${paragraphs}${link}` };
}

// ------------------------------------------------------------ sending

/** Sends through Amazon SES. The AWS keys are read from .env by Amazon's own package. */
export function sesSender(from: string, region: string): SendEmail {
  const client = new SESv2Client({ region });
  return async (message) => {
    await client.send(
      new SendEmailCommand({
        FromEmailAddress: from,
        Destination: { ToAddresses: [message.to] },
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: 'UTF-8' },
            Body: {
              Text: { Data: message.text, Charset: 'UTF-8' },
              Html: { Data: message.html, Charset: 'UTF-8' },
            },
          },
        },
      }),
    );
  };
}

/** Prints each email in the server console instead of sending it (no SES yet). */
export function consoleSender(logger = new Logger('Emails')): SendEmail {
  return async (message) => {
    logger.log(`Email to ${message.to} (SES isn't set up): ${message.subject}\n${message.text}`);
  };
}

/** The four SES settings in .env. All four, or emails stay in the console. */
const SES_SETTINGS = [
  'SES_FROM_EMAIL',
  'AWS_REGION',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
] as const;

/** True when all four SES settings are set. Half set up counts as not set up. */
export function sesIsSetUp(env: NodeJS.ProcessEnv): boolean {
  return SES_SETTINGS.every((name) => env[name]);
}

/**
 * How emails leave the server: SES when it's set up, otherwise the console.
 * Null in tests (NODE_ENV "test"): EmailService keeps them in a list, so a
 * test never emails a real person, even with SES keys in .env.
 */
export function chooseSender(env: NodeJS.ProcessEnv = process.env): SendEmail | null {
  if (env.NODE_ENV === 'test') return null;
  if (sesIsSetUp(env)) return sesSender(env.SES_FROM_EMAIL!, env.AWS_REGION!);
  return consoleSender();
}
