// Makes NotificationsService available to the whole server.
//
// @Global, like EmailModule: any feature can ask for NotificationsService
// without importing this module. Which notifier it uses is decided once, at
// startup (chooseNotifier in notifications.ts), after ConfigModule has
// loaded .env.

import { Global, Module } from '@nestjs/common';
import { chooseNotifier } from './notifications';
import { NotificationsService } from './notifications.service';

@Global()
@Module({
  providers: [
    { provide: NotificationsService, useFactory: () => new NotificationsService(chooseNotifier()) },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
