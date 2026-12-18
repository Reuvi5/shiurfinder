// Browser notifications' web addresses (FR-15).
//
// The website asks for the key, subscribes with the browser, and sends the
// result here. Nothing is sent from these routes: they only remember which
// browsers to reach when an alert happens.

import { Body, Controller, Delete, Get, HttpCode, Put, UseGuards } from '@nestjs/common';
import type { PushKey } from '@shiurfinder/shared';
import type { SignedInUser } from '../../core/auth/auth.service';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import { SignedInGuard } from '../../core/auth/signed-in.guard';
import { PushService } from '../../core/notifications/push.service';
import { ZodValidationPipe } from '../../core/validation/zod-validation.pipe';
import { PushQueries } from './alerts.push.queries';
import { pushSubscriptionSchema, type PushSubscriptionInput } from './alerts.push.validation';

@Controller('push')
export class PushController {
  constructor(
    private readonly push: PushService,
    private readonly queries: PushQueries,
  ) {}

  /**
   * GET /push/key: the key a browser needs to subscribe, or null when Web
   * Push isn't set up. No sign-in: it's a public key, and the website asks
   * before it knows whether to offer notifications at all.
   */
  @Get('key')
  key(): PushKey {
    return { publicKey: this.push.publicKey };
  }

  /** PUT /push/subscriptions: remember this browser. Sending it twice is fine. */
  @Put('subscriptions')
  @UseGuards(SignedInGuard)
  @HttpCode(204)
  async subscribe(
    @CurrentUser() user: SignedInUser,
    @Body(new ZodValidationPipe(pushSubscriptionSchema)) subscription: PushSubscriptionInput,
  ): Promise<void> {
    await this.queries.save(user.id, subscription);
  }

  /** DELETE /push/subscriptions: forget this browser. */
  @Delete('subscriptions')
  @UseGuards(SignedInGuard)
  @HttpCode(204)
  async unsubscribe(
    @CurrentUser() user: SignedInUser,
    @Body(new ZodValidationPipe(pushSubscriptionSchema.pick({ endpoint: true })))
    body: { endpoint: string },
  ): Promise<void> {
    await this.queries.remove(user.id, body.endpoint);
  }
}
