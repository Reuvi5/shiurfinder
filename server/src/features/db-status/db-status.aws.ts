// The only file that talks to AWS's RDS API: asks what state the database is
// in, and starts it.
//
// Which database comes from DATABASE_URL's address, so there's nothing extra to
// set. The AWS keys are the same ones SES uses (.env), read by Amazon's own
// package. They need rds:DescribeDBInstances and rds:StartDBInstance (README).

import { DescribeDBInstancesCommand, RDSClient, StartDBInstanceCommand } from '@aws-sdk/client-rds';

/** Which RDS database, and the AWS region it's in. */
export interface RdsTarget {
  instanceId: string;
  region: string;
}

/** One RDS database. Tests use a fake instead of AWS. */
export interface RdsInstance {
  /** AWS's word for its state, e.g. 'available', 'stopped', 'starting'. */
  state(): Promise<string>;
  start(): Promise<void>;
}

/**
 * Reads the database's name and region out of an RDS address:
 * `...@shiurfinder-db.c2hk8ucusgbx.us-east-1.rds.amazonaws.com:5432/...` gives
 * `{ instanceId: 'shiurfinder-db', region: 'us-east-1' }`. Null for anything
 * else (e.g. localhost), so the local Docker database never calls AWS.
 */
export function rdsTarget(databaseUrl: string | undefined): RdsTarget | null {
  if (!databaseUrl) return null;
  let host: string;
  try {
    host = new URL(databaseUrl).hostname;
  } catch {
    return null;
  }
  const match = /^([a-z0-9-]+)\.[a-z0-9]+\.([a-z0-9-]+)\.rds\.amazonaws\.com$/i.exec(host);
  return match ? { instanceId: match[1], region: match[2] } : null;
}

/** The real database on AWS. */
export class AwsRdsInstance implements RdsInstance {
  private readonly client: RDSClient;

  constructor(private readonly target: RdsTarget) {
    this.client = new RDSClient({ region: target.region });
  }

  async state(): Promise<string> {
    const reply = await this.client.send(
      new DescribeDBInstancesCommand({ DBInstanceIdentifier: this.target.instanceId }),
    );
    const state = reply.DBInstances?.[0]?.DBInstanceStatus;
    if (!state) throw new Error(`AWS didn't say what state ${this.target.instanceId} is in`);
    return state;
  }

  async start(): Promise<void> {
    await this.client.send(
      new StartDBInstanceCommand({ DBInstanceIdentifier: this.target.instanceId }),
    );
  }
}
