// Ties the publisher-request feature's pieces together for NestJS (FR-17).
//
// Same layout as map/:
//   publisher-requests.controller.ts  receives the request and checks it (.validation.ts)
//   publisher-requests.service.ts     decides whether they may ask, emails the moderators
//   publisher-requests.queries.ts     reads and writes the database

import { Module } from '@nestjs/common';
import { PublisherRequestsController } from './publisher-requests.controller';
import { PublisherRequestsQueries } from './publisher-requests.queries';
import { PublisherRequestsService } from './publisher-requests.service';

@Module({
  controllers: [PublisherRequestsController],
  providers: [PublisherRequestsService, PublisherRequestsQueries],
})
export class PublisherRequestsModule {}
