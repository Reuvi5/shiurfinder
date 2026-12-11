// The web address for asking to become a publisher (FR-17). Checks the input,
// calls PublisherRequestsService, and returns the result as JSON. No logic here.

import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import type { PublisherRequestResult } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { PublisherRequestsService } from './publisher-requests.service';
import {
  publisherRequestSchema,
  type PublisherRequestInput,
} from './publisher-requests.validation';

@Controller('publisher-requests')
export class PublisherRequestsController {
  constructor(private readonly service: PublisherRequestsService) {}

  /** POST /publisher-requests: ask to add a shul, or yourself as a maggid shiur. */
  @Post()
  @UseGuards(SignedInGuard)
  request(
    @CurrentUser() user: SignedInUser,
    @Body(new ZodValidationPipe(publisherRequestSchema)) input: PublisherRequestInput,
  ): Promise<PublisherRequestResult> {
    return this.service.request(user.id, input);
  }
}
