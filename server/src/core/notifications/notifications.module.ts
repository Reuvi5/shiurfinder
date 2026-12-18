// Makes NotificationsService available to the whole server.
//
// @Global, like EmailModule: any feature can ask for NotificationsService
// without importing this module. Which notifier it uses is decided once, at
// startup (chooseNotifier in notifications.ts), after ConfigModule has
// loaded .env.

import { Global, Module } from '@nestjs/common';
import { chooseNotifier } from './notifications';
import { NotificationsService } from './notifications.service';
import { choosePusher, pushPublicKey } from './push';
import { PushService } from './push.service';

@Global()
@Module({
  providers: [
    { provide: NotificationsService, useFactory: () => new NotificationsService(chooseNotifier()) },
    { provide: PushService, useFactory: () => new PushService(choosePusher(), pushPublicKey()) },
  ],
  exports: [NotificationsService, PushService],
})
export class NotificationsModule {}
