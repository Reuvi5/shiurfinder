// Ties the moderator page's pieces together for NestJS (FR-23).
//
// Same layout as map/:
//   moderation.controller.ts  receives the request and checks it (moderation.validation.ts)
//   moderation.service.ts     checks it's a moderator, sends the emails
//   moderation.queries.ts     reads and writes the database

import { Module } from '@nestjs/common';
import { ModerationController } from './moderation.controller';
import { ModerationQueries } from './moderation.queries';
import { ModerationService } from './moderation.service';

@Module({
  controllers: [ModerationController],
  providers: [ModerationService, ModerationQueries],
})
export class ModerationModule {}
