// Ties the team feature's pieces together for NestJS (FR-18).
//
// Same layout as map/:
//   team.controller.ts  receives the request and checks it (team.validation.ts)
//   team.service.ts     decides who may see or change the team, sends invitations
//   team.queries.ts     reads and writes the database

import { Module } from '@nestjs/common';
import { TeamController } from './team.controller';
import { TeamQueries } from './team.queries';
import { TeamService } from './team.service';

@Module({
  controllers: [TeamController],
  providers: [TeamService, TeamQueries],
})
export class TeamModule {}
