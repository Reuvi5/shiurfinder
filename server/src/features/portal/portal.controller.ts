// The publisher portal's web addresses (FR-20). Checks the input, calls
// PortalService, and returns the result as JSON. No logic here.
//
// Needs sign-in. Whose shul they may post at is checked in the service (NFR-4).

import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import type { NewShiurResult, PortalOptions } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { PortalService } from './portal.service';
import { newShiurSchema, type NewShiurInput } from './portal.validation';

@Controller('portal')
@UseGuards(SignedInGuard)
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  /** GET /portal/options: the user's shuls and their rooms, maggidei shiur and lists the form offers. */
  @Get('options')
  options(@CurrentUser() user: SignedInUser): Promise<PortalOptions> {
    return this.portalService.options(user);
  }

  /** POST /portal/shiurim: post a new weekly or featured shiur. */
  @Post('shiurim')
  create(
    @CurrentUser() user: SignedInUser,
    @Body(new ZodValidationPipe(newShiurSchema)) input: NewShiurInput,
  ): Promise<NewShiurResult> {
    return this.portalService.create(input, user);
  }
}
