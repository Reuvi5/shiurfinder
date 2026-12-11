// A publisher's team's web addresses (FR-18). Checks the input, calls
// TeamService, and returns the result as JSON. No logic here.
//
// Everything needs sign-in except GET /team/invites/:token, which the /join
// page shows to someone who may not have an account yet.

import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import type { InviteInfo, JoinedTeam, MyPublisher, Team } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { TeamService } from './team.service';
import { newInviteSchema, type NewInviteInput } from './team.validation';

@Controller('team')
export class TeamController {
  constructor(private readonly service: TeamService) {}

  /** GET /team/mine: the publishers I'm on the team of. Before :publisherId, so "mine" isn't taken as an id. */
  @Get('mine')
  @UseGuards(SignedInGuard)
  mine(@CurrentUser() user: SignedInUser): Promise<MyPublisher[]> {
    return this.service.mine(user);
  }

  /** GET /team/invites/:token: what an invitation is for. No sign-in needed. */
  @Get('invites/:token')
  inviteInfo(@Param('token') token: string): Promise<InviteInfo> {
    return this.service.inviteInfo(token);
  }

  /** POST /team/invites/:token/accept: join the team. */
  @Post('invites/:token/accept')
  @HttpCode(200)
  @UseGuards(SignedInGuard)
  accept(@CurrentUser() user: SignedInUser, @Param('token') token: string): Promise<JoinedTeam> {
    return this.service.accept(user, token);
  }

  /** GET /team/:publisherId: who is on the team, and open invitations. */
  @Get(':publisherId')
  @UseGuards(SignedInGuard)
  team(@CurrentUser() user: SignedInUser, @Param('publisherId') id: string): Promise<Team> {
    return this.service.team(user, id);
  }

  /** POST /team/:publisherId/invites: email an invitation. */
  @Post(':publisherId/invites')
  @HttpCode(204)
  @UseGuards(SignedInGuard)
  invite(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') id: string,
    @Body(new ZodValidationPipe(newInviteSchema)) input: NewInviteInput,
  ): Promise<void> {
    return this.service.invite(user, id, input);
  }

  /** DELETE /team/:publisherId/invites/:inviteId: cancel an invitation. */
  @Delete(':publisherId/invites/:inviteId')
  @HttpCode(204)
  @UseGuards(SignedInGuard)
  cancelInvite(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') id: string,
    @Param('inviteId') inviteId: string,
  ): Promise<void> {
    return this.service.cancelInvite(user, id, inviteId);
  }

  /** DELETE /team/:publisherId/members/:userId: remove a delegate, or leave. */
  @Delete(':publisherId/members/:userId')
  @HttpCode(204)
  @UseGuards(SignedInGuard)
  removeMember(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') id: string,
    @Param('userId') memberId: string,
  ): Promise<void> {
    return this.service.removeMember(user, id, memberId);
  }
}
