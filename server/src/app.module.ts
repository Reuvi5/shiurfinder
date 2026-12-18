// The list of everything the server is made of.
//
// NestJS builds the app from "modules". Each feature folder (map/, and later
// shiurim/, accounts/, ...) has its own module, and it only runs once it is
// added to `imports` below.

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './core/auth/auth.module';
import { DatabaseModule } from './core/database/database.module';
import { HealthController } from './features/health/health.controller';
import { MapModule } from './features/map/map.module';
import { ShiurPageModule } from './features/shiur-page/shiur-page.module';
import { PublishersModule } from './features/publishers/publishers.module';
import { PortalModule } from './features/portal/portal.module';
import { AccountModule } from './features/account/account.module';
import { ScheduleModule } from './features/schedule/schedule.module';
import { ReportsModule } from './features/reports/reports.module';
import { DbStatusModule } from './features/db-status/db-status.module';
import { EmailModule } from './core/email/email.module';
import { NotificationsModule } from './core/notifications/notifications.module';
import { ScheduleModule as CronModule } from '@nestjs/schedule';
import { AlertsModule } from './features/alerts/alerts.module';
import { PublisherRequestsModule } from './features/publisher-requests/publisher-requests.module';
import { ModerationModule } from './features/moderation/moderation.module';
import { TeamModule } from './features/team/team.module';

@Module({
  imports: [
    // Loads the .env file at the repo root into process.env.
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../.env', '.env'] }),
    DatabaseModule,
    AuthModule,
    MapModule,
    ShiurPageModule,
    PublishersModule,
    PortalModule,
    AccountModule,
    ScheduleModule,
    ReportsModule,
    DbStatusModule,
    EmailModule,
    NotificationsModule,
    // Runs the every-minute reminder job (features/alerts/alerts.reminders.ts).
    // Aliased: ScheduleModule below is My Schedule (FR-11), a different thing.
    CronModule.forRoot(),
    AlertsModule,
    PublisherRequestsModule,
    ModerationModule,
    TeamModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
