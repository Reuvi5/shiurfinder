// Ties the database status feature's pieces together for NestJS.
//
//   db-status.controller.ts  receives the request and checks it (db-status.validation.ts)
//   db-status.service.ts     decides what to show and whether Start may start it
//   db-status.queries.ts     asks the database if it answers
//   db-status.aws.ts         asks AWS what state it's in, and starts it

import { Module } from '@nestjs/common';
import { AwsRdsInstance, rdsTarget } from './db-status.aws';
import { DbStatusController } from './db-status.controller';
import { DbStatusQueries } from './db-status.queries';
import { DB_STATUS_SETTINGS, DbStatusService, type DbStatusSettings } from './db-status.service';

/** Reads .env once, when the server starts. */
function settingsFromEnv(): DbStatusSettings {
  const target = rdsTarget(process.env.DATABASE_URL);
  const hasKeys = Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
  return {
    instanceId: target?.instanceId ?? null,
    rds: target && hasKeys ? new AwsRdsInstance(target) : null,
    adminKey: process.env.DB_ADMIN_KEY || null,
  };
}

@Module({
  controllers: [DbStatusController],
  providers: [
    DbStatusService,
    DbStatusQueries,
    { provide: DB_STATUS_SETTINGS, useFactory: settingsFromEnv },
  ],
})
export class DbStatusModule {}
