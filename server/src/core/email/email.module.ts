// Makes EmailService available to the whole server.
//
// @Global, like DatabaseModule: any feature can ask for EmailService without
// importing this module. Which sender it uses is decided once, at startup
// (chooseSender in email.ts), after ConfigModule has loaded .env.

import { Global, Module } from '@nestjs/common';
import { chooseSender } from './email';
import { EmailService } from './email.service';

@Global()
@Module({
  providers: [{ provide: EmailService, useFactory: () => new EmailService(chooseSender()) }],
  exports: [EmailService],
})
export class EmailModule {}
