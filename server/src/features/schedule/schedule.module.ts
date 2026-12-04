// Ties saves, follows and My Schedule together for NestJS (FR-11, FR-12).
//
// Same layout as map/:
//   schedule.controller.ts  receives the request and checks it (schedule.validation.ts)
//   schedule.service.ts     decides what may be saved or followed
//   schedule.queries.ts     reads and writes the database

import { Module } from '@nestjs/common';
import { ScheduleController } from './schedule.controller';
import { ScheduleQueries } from './schedule.queries';
import { ScheduleService } from './schedule.service';

@Module({
  controllers: [ScheduleController],
  providers: [ScheduleService, ScheduleQueries],
})
export class ScheduleModule {}
