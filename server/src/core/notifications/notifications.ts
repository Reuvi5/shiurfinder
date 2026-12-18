// The parts every alert shares: its shape, writing one, and how it leaves the
// server (Amazon SNS, the console, or nowhere in tests).
//
// The design document's choice: a user who turns alerts on gets their own SNS
// topic and subscribes their email to it once, by clicking the link Amazon
// sends them. Every later alert is published to that topic (FR-15).
//
// Account emails (verification, password reset, invitations) are not alerts:
// they go through SES instead, see core/email/.
//
// What each alert says lives with the feature that sends it. Features send
// through NotificationsService (notifications.service.ts), not these directly.

import { Logger } from '@nestjs/common';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
} from '@aws-sdk/client-sns';

/** One finished alert, ready to publish to a user's topic. */
export interface OutgoingAlert {
  /** The user's own topic (User.snsTopicArn in schema.prisma). */
  topicArn: string;
  /** The email's subject line. Plain ASCII, one line, 100 characters at most. */
  subject: string;
  /** The body. SNS sends plain text only: no HTML, no styling, no links styled as buttons. */
  message: string;
}

/** What the server does with SNS. Each call throws if Amazon refused it. */
export interface Notifier {
  /** Makes a user's topic and subscribes their email. They confirm by clicking Amazon's link. */
  createTopic(name: string, email: string): Promise<string>;
  /** Publishes one alert to a user's topic. */
  publish(alert: OutgoingAlert): Promise<void>;
  /** Removes a user's topic when they delete their account (FR-4). */
  deleteTopic(topicArn: string): Promise<void>;
}

// ------------------------------------------------------------ writing

/** Amazon rejects a subject longer than this. */
export const MAX_SUBJECT = 100;

/** Shown when a title has nothing Amazon will accept in a subject line. */
const FALLBACK_SUBJECT = 'ShiurFinder';

/**
 * A subject line Amazon will accept: plain ASCII, one line, short enough.
 *
 * A shiur named in Hebrew would otherwise be refused, so anything outside
 * plain ASCII is dropped here and the full name is kept in the body, which
 * has no such limit.
 */
export function subjectFor(text: string): string {
  const plain = text
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!plain) return FALLBACK_SUBJECT;
  return plain.length > MAX_SUBJECT ? `${plain.slice(0, MAX_SUBJECT - 3)}...` : plain;
}

/**
 * An alert of a few lines. Unlike an email there is nothing to escape: SNS
 * sends the text as it is, so a shul named "<b>Beth</b>" arrives as typed.
 */
export function writeAlert(topicArn: string, subject: string, lines: string[]): OutgoingAlert {
  return { topicArn, subject: subjectFor(subject), message: lines.join('\n\n') };
}

/**
 * A user's topic name. Amazon allows letters, numbers, hyphens and
 * underscores only; a cuid is letters and numbers, so the id goes in as it is.
 */
export function topicNameFor(userId: string): string {
  return `shiurfinder-user-${userId}`;
}

// ------------------------------------------------------------ sending

/** Sends through Amazon SNS. The AWS keys are read from .env by Amazon's own package. */
export function snsNotifier(region: string): Notifier {
  const client = new SNSClient({ region });
  return {
    async createTopic(name, email) {
      // Making a topic that already exists returns the existing one, so a
      // second try after a failed subscribe is safe.
      const { TopicArn } = await client.send(new CreateTopicCommand({ Name: name }));
      if (!TopicArn) throw new Error('SNS created the topic but returned no ARN');
      await client.send(new SubscribeCommand({ TopicArn, Protocol: 'email', Endpoint: email }));
      return TopicArn;
    },
    async publish({ topicArn, subject, message }) {
      await client.send(
        new PublishCommand({ TopicArn: topicArn, Subject: subject, Message: message }),
      );
    },
    async deleteTopic(topicArn) {
      await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
    },
  };
}

/** Prints each alert in the server console instead of sending it (no SNS yet). */
export function consoleNotifier(logger = new Logger('Alerts')): Notifier {
  return {
    async createTopic(name, email) {
      logger.log(`Alert topic for ${email} (SNS isn't set up): ${name}`);
      return `arn:aws:sns:console:000000000000:${name}`;
    },
    async publish({ topicArn, subject, message }) {
      logger.log(`Alert to ${topicArn} (SNS isn't set up): ${subject}\n${message}`);
    },
    async deleteTopic(topicArn) {
      logger.log(`Alert topic removed (SNS isn't set up): ${topicArn}`);
    },
  };
}

/** The three SNS settings in .env. All three, or alerts stay in the console. */
const SNS_SETTINGS = ['AWS_REGION', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY'] as const;

/** True when all three are set. Half set up counts as not set up. */
export function snsIsSetUp(env: NodeJS.ProcessEnv): boolean {
  return SNS_SETTINGS.every((name) => env[name]);
}

/**
 * How alerts leave the server: SNS when it's set up, otherwise the console.
 * Null in tests (NODE_ENV "test"): NotificationsService keeps them in a list,
 * so a test never emails a real person, even with AWS keys in .env.
 */
export function chooseNotifier(env: NodeJS.ProcessEnv = process.env): Notifier | null {
  if (env.NODE_ENV === 'test') return null;
  if (snsIsSetUp(env)) return snsNotifier(env.AWS_REGION!);
  return consoleNotifier();
}
