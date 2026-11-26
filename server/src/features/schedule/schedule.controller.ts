// The web addresses (routes) for saves, follows and My Schedule (FR-11,
// FR-12). Checks the input, calls ScheduleService, and returns the result as
// JSON. No logic here.
//
// Every route needs an account (FR-1): a guest gets 401 NOT_SIGNED_IN, which
// the website shows as "Sign in to do that."

import { Body, Controller, Delete, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import type {
  FollowingResult,
  FollowStatus,
  MyScheduleResult,
  SaveStatus,
} from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { ScheduleService } from './schedule.service';
import { saveSchema, type SaveInput } from './schedule.validation';

@Controller()
@UseGuards(SignedInGuard)
export class ScheduleController {
  constructor(private readonly scheduleService: ScheduleService) {}

  // ---------------------------------------------------------------- My Schedule

  /** GET /schedule: the next 14 days of saved and followed shiurim (FR-11). */
  @Get('schedule')
  schedule(@CurrentUser() user: SignedInUser): Promise<MyScheduleResult> {
    return this.scheduleService.schedule(user.id);
  }

  // ---------------------------------------------------------------- saves

  /** GET /saves/:occurrenceId: is this date saved, and how. */
  @Get('saves/:occurrenceId')
  saveStatus(
    @CurrentUser() user: SignedInUser,
    @Param('occurrenceId') occurrenceId: string,
  ): Promise<SaveStatus> {
    return this.scheduleService.saveStatus(user.id, occurrenceId);
  }

  /** PUT /saves/:occurrenceId { scope }: save "this date" or "every week" (FR-11). */
  @Put('saves/:occurrenceId')
  save(
    @CurrentUser() user: SignedInUser,
    @Param('occurrenceId') occurrenceId: string,
    @Body(new ZodValidationPipe(saveSchema)) input: SaveInput,
  ): Promise<SaveStatus> {
    return this.scheduleService.save(user.id, occurrenceId, input.scope);
  }

  /** DELETE /saves/:occurrenceId?scope=: remove that save. */
  @Delete('saves/:occurrenceId')
  unsave(
    @CurrentUser() user: SignedInUser,
    @Param('occurrenceId') occurrenceId: string,
    @Query(new ZodValidationPipe(saveSchema)) input: SaveInput,
  ): Promise<SaveStatus> {
    return this.scheduleService.unsave(user.id, occurrenceId, input.scope);
  }

  // ---------------------------------------------------------------- follows

  /** GET /follows: everyone the user follows, A to Z (FR-12), for the account page. */
  @Get('follows')
  following(@CurrentUser() user: SignedInUser): Promise<FollowingResult> {
    return this.scheduleService.following(user.id);
  }

  /** GET /follows/:publisherId: is the user following this shul or maggid shiur. */
  @Get('follows/:publisherId')
  followStatus(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') publisherId: string,
  ): Promise<FollowStatus> {
    return this.scheduleService.followStatus(user.id, publisherId);
  }

  /** PUT /follows/:publisherId: follow (FR-12). */
  @Put('follows/:publisherId')
  follow(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') publisherId: string,
  ): Promise<FollowStatus> {
    return this.scheduleService.follow(user.id, publisherId);
  }

  /** DELETE /follows/:publisherId: unfollow (FR-12). */
  @Delete('follows/:publisherId')
  unfollow(
    @CurrentUser() user: SignedInUser,
    @Param('publisherId') publisherId: string,
  ): Promise<FollowStatus> {
    return this.scheduleService.unfollow(user.id, publisherId);
  }
}
