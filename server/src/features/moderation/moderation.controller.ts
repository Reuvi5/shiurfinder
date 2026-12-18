// The moderator page's web addresses (FR-23). Checks the input, calls
// ModerationService, and returns the result as JSON. No logic here.
//
// Needs sign-in; the service checks it's a moderator (NFR-4).

import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import type { PendingPublisher } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { ModerationService } from './moderation.service';
import { rejectionSchema, type RejectionInput } from './moderation.validation';

@Controller('moderation')
@UseGuards(SignedInGuard)
export class ModerationController {
  constructor(private readonly service: ModerationService) {}

  /** GET /moderation/requests: publishers waiting for approval. */
  @Get('requests')
  pending(@CurrentUser() user: SignedInUser): Promise<PendingPublisher[]> {
    return this.service.pending(user);
  }

  /** POST /moderation/requests/:id/approve */
  @Post('requests/:id/approve')
  @HttpCode(204)
  approve(@CurrentUser() user: SignedInUser, @Param('id') id: string): Promise<void> {
    return this.service.approve(user, id);
  }

  /** POST /moderation/requests/:id/reject: removes the request. */
  @Post('requests/:id/reject')
  @HttpCode(204)
  reject(
    @CurrentUser() user: SignedInUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(rejectionSchema)) input: RejectionInput,
  ): Promise<void> {
    return this.service.reject(user, id, input);
  }
}
