// Ties the SNS events route together for NestJS (FR-15).
//
//   alerts.controller.ts  receives what Amazon posts, and refuses anything else
//   alerts.service.ts     what each kind of message means
//   alerts.sns.ts         checking Amazon really sent it
//   alerts.reminders.ts   the every-minute job: a saved shiur is about to start
//   alerts.queries.ts     reads what's due and writes down what went out
//
// Sending alerts out is core/notifications/, not this feature.

import { Module } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsQueries } from './alerts.queries';
import { RemindersJob } from './alerts.reminders';
import { AlertsService } from './alerts.service';

@Module({
  controllers: [AlertsController],
  providers: [AlertsService, AlertsQueries, RemindersJob],
})
export class AlertsModule {}
