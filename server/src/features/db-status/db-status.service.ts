// Decides what the status page shows, and whether Start may start the database.
//
// Start can't use sign-in to check who's asking: accounts live in the database,
// which is the thing that's down. So it takes a shared key (DB_ADMIN_KEY in
// .env) instead. It can only start the database, never stop or change it.

import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { DbStatus, DbStatusProblem } from '@shiurfinder/shared';
import type { RdsInstance } from './db-status.aws';
import { MAX_WRONG_KEYS, WRONG_KEY_WINDOW_MS } from './db-status.constants';
import { DbStatusQueries } from './db-status.queries';

/** What the service needs from .env, read once in db-status.module.ts. */
export interface DbStatusSettings {
  /** e.g. "shiurfinder-db". Null when DATABASE_URL isn't on AWS. */
  instanceId: string | null;
  /** Null when not on AWS or there are no AWS keys. */
  rds: RdsInstance | null;
  /** DB_ADMIN_KEY. Null (unset) means Start is turned off. */
  adminKey: string | null;
}

export const DB_STATUS_SETTINGS = Symbol('DB_STATUS_SETTINGS');

/** AWS's answer, or why there isn't one. */
interface AwsAnswer {
  state: string | null;
  problem: DbStatusProblem | null;
}

/** True if the two strings match, taking the same time either way (no guessing by timing). */
function sameKey(given: string, expected: string): boolean {
  const hash = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(hash(given), hash(expected));
}

@Injectable()
export class DbStatusService {
  private readonly logger = new Logger(DbStatusService.name);
  /** When each recent wrong key was tried. */
  private wrongKeys: number[] = [];

  constructor(
    private readonly queries: DbStatusQueries,
    @Inject(DB_STATUS_SETTINGS) private readonly settings: DbStatusSettings,
  ) {}

  /** GET /db-status: does the database answer, and what AWS says about it. */
  async status(): Promise<DbStatus> {
    const [reachable, aws] = await Promise.all([this.queries.ping(), this.askAws()]);
    return {
      reachable,
      instanceId: this.settings.instanceId,
      awsState: aws.state,
      problem: aws.problem,
      canStart: aws.state === 'stopped' && this.settings.adminKey !== null,
    };
  }

  /**
   * POST /db-status/start: starts the database if the key is right and AWS
   * says it's stopped. Starting one that's already starting or up is refused,
   * not repeated, so pressing twice is harmless.
   */
  async start(key: string, now = new Date()): Promise<DbStatus> {
    this.checkKey(key, now.getTime());

    const aws = await this.askAws();
    if (aws.problem) {
      throw new ServiceUnavailableException({
        code: 'AWS_UNAVAILABLE',
        message: `Can't reach AWS (${aws.problem})`,
      });
    }
    if (aws.state !== 'stopped') {
      throw new ConflictException({
        code: 'DB_NOT_STOPPED',
        message: `The database is ${aws.state}, not stopped`,
      });
    }

    try {
      await this.settings.rds!.start();
    } catch (error) {
      this.logger.error(`AWS refused to start the database: ${String(error)}`);
      throw new ServiceUnavailableException({
        code: 'AWS_UNAVAILABLE',
        message: 'AWS refused to start the database',
      });
    }
    this.logger.log(`Starting ${this.settings.instanceId} (Start button on /status)`);
    return {
      reachable: false,
      instanceId: this.settings.instanceId,
      awsState: 'starting',
      problem: null,
      canStart: false,
    };
  }

  // ------------------------------------------------------------ helpers

  /**
   * Refuses a missing or wrong key. After MAX_WRONG_KEYS wrong ones in
   * WRONG_KEY_WINDOW_MS, refuses every key until the oldest one is old enough,
   * so the key can't be guessed by trying thousands.
   */
  private checkKey(key: string, now: number): void {
    const { adminKey } = this.settings;
    if (adminKey === null) {
      throw new ForbiddenException({
        code: 'NO_ADMIN_KEY',
        message: 'DB_ADMIN_KEY is not set on the server',
      });
    }

    this.wrongKeys = this.wrongKeys.filter((at) => now - at < WRONG_KEY_WINDOW_MS);
    if (this.wrongKeys.length >= MAX_WRONG_KEYS) {
      throw new HttpException(
        { code: 'TOO_MANY_REQUESTS', message: 'Too many wrong keys' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!sameKey(key, adminKey)) {
      this.wrongKeys.push(now);
      throw new ForbiddenException({ code: 'WRONG_ADMIN_KEY', message: 'Wrong admin key' });
    }
  }

  /** Asks AWS what state the database is in. Never throws: a failure becomes `problem`. */
  private async askAws(): Promise<AwsAnswer> {
    const { instanceId, rds } = this.settings;
    if (instanceId === null) return { state: null, problem: 'NOT_RDS' };
    if (rds === null) return { state: null, problem: 'NO_KEYS' };
    try {
      return { state: await rds.state(), problem: null };
    } catch (error) {
      this.logger.warn(`Couldn't ask AWS about ${instanceId}: ${String(error)}`);
      return { state: null, problem: 'AWS_FAILED' };
    }
  }
}
