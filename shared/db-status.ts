// Types for the database status page (/status): is the AWS database up, and
// starting it when it's stopped.
//
// Not in the SRS or design doc: added so the team can see and fix a stopped
// database from the app itself (server: features/db-status/).

/**
 * Why AWS couldn't say what state the database is in.
 * NOT_RDS: DATABASE_URL isn't an AWS address (e.g. the local Docker database).
 * NO_KEYS: AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY aren't set.
 * AWS_FAILED: AWS refused or didn't answer (often: the keys lack RDS permission).
 */
export type DbStatusProblem = 'NOT_RDS' | 'NO_KEYS' | 'AWS_FAILED';

/** GET /db-status response. */
export interface DbStatus {
  /** The server just ran a query on the database and got an answer. */
  reachable: boolean;
  /** The database's name in AWS, e.g. "shiurfinder-db". Null when it isn't on AWS. */
  instanceId: string | null;
  /**
   * What AWS says, e.g. 'available', 'stopped', 'starting', 'stopping'.
   * Null when AWS couldn't be asked: `problem` says why.
   */
  awsState: string | null;
  problem: DbStatusProblem | null;
  /** The Start button works now: AWS says stopped, and the server has an admin key set. */
  canStart: boolean;
}

/** POST /db-status/start body. */
export interface StartDatabase {
  /** Must match DB_ADMIN_KEY in the server's .env. */
  key: string;
}
