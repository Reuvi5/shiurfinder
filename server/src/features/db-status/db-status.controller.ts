// The database status page's web addresses. Checks the input, calls
// DbStatusService, and returns the result as JSON. No logic here.
//
// No sign-in: when the database is down, nobody can sign in. Start checks a
// shared key instead (db-status.service.ts).

import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import type { DbStatus } from '@shiurfinder/shared';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { DbStatusService } from './db-status.service';
import { startDatabaseSchema, type StartDatabaseInput } from './db-status.validation';

@Controller('db-status')
export class DbStatusController {
  constructor(private readonly dbStatusService: DbStatusService) {}

  /** GET /db-status: is the database up, and what AWS says about it. */
  @Get()
  status(): Promise<DbStatus> {
    return this.dbStatusService.status();
  }

  /** POST /db-status/start: starts the database if it's stopped. Needs DB_ADMIN_KEY. */
  @Post('start')
  @HttpCode(200)
  start(
    @Body(new ZodValidationPipe(startDatabaseSchema)) input: StartDatabaseInput,
  ): Promise<DbStatus> {
    return this.dbStatusService.start(input.key);
  }
}
