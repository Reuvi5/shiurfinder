// Turns the server's database status into what /status says: a headline, a
// line on what to do, and a color.

import type { DbStatus } from '@shiurfinder/shared';

/** good = green, busy = amber (wait), bad = red (something to fix). */
export type StatusTone = 'good' | 'busy' | 'bad';

export interface StatusSummary {
  tone: StatusTone;
  headline: string;
  /** What it means or what to do. Null when there's nothing to add. */
  detail: string | null;
}

/** AWS states that end on their own: wait, don't press anything. */
const BUSY_STATES = new Set([
  'starting',
  'rebooting',
  'modifying',
  'backing-up',
  'configuring-enhanced-monitoring',
  'upgrading',
  'maintenance',
]);

/** Why the server couldn't ask AWS, in words. */
const PROBLEM_TEXT = {
  NOT_RDS:
    "The server's DATABASE_URL isn't the AWS database. If it's the local one, is Docker running?",
  NO_KEYS: "The server has no AWS keys, so it can't check AWS or start the database (README).",
  AWS_FAILED: "AWS didn't answer. The server's AWS keys may need RDS permission (README).",
} as const;

/** What /status says for this status. */
export function describeStatus(status: DbStatus): StatusSummary {
  const { reachable, awsState, problem } = status;

  if (awsState === 'stopped') {
    return {
      tone: 'bad',
      headline: 'The database is stopped',
      detail: status.canStart
        ? 'Press Start to start it. It takes about 5 to 10 minutes.'
        : "Start is turned off: DB_ADMIN_KEY isn't set on the server.",
    };
  }
  if (awsState === 'stopping') {
    return {
      tone: 'busy',
      headline: 'The database is stopping',
      detail: 'Wait until it has stopped, then start it again here.',
    };
  }
  if (awsState !== null && BUSY_STATES.has(awsState)) {
    return {
      tone: 'busy',
      headline: `The database is ${awsState.replace(/-/g, ' ')}`,
      detail: 'This takes a few minutes. This page checks again every 15 seconds.',
    };
  }

  if (reachable) {
    return {
      tone: 'good',
      headline: 'The database is up',
      detail: problem === 'NOT_RDS' ? 'This is a local database, not the AWS one.' : null,
    };
  }

  if (awsState === 'available') {
    // Up on AWS, but this server can't get through.
    return {
      tone: 'bad',
      headline: "AWS says the database is up, but the server can't reach it",
      detail:
        "Usually the server's IP address isn't allowed through the AWS firewall (README, Getting started).",
    };
  }
  if (awsState !== null) {
    return {
      tone: 'bad',
      headline: `AWS says the database is ${awsState.replace(/-/g, ' ')}`,
      detail: 'This needs fixing in the AWS console.',
    };
  }
  return {
    tone: 'bad',
    headline: "The server can't reach the database",
    detail: problem ? PROBLEM_TEXT[problem] : null,
  };
}
