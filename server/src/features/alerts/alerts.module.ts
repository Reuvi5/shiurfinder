// Ties the SNS events route together for NestJS (FR-15).
//
//   alerts.controller.ts  receives what Amazon posts, and refuses anything else
//   alerts.service.ts     what each kind of message means
//   alerts.sns.ts         checking Amazon really sent it
//
// Sending alerts out is core/notifications/, not this feature.

import { Module } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';

@Module({
  controllers: [AlertsController],
  providers: [AlertsService],
})
export class AlertsModule {}
