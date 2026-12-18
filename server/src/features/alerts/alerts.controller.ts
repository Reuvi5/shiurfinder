// POST /sns/events: where Amazon posts what we published (FR-15).
//
// No login, because Amazon can't sign in. Amazon's signature stands in for
// one: a message that doesn't carry a real one is refused, so finding this
// URL isn't enough to make the server email anybody.
//
// Amazon sends its body as text/plain, not JSON. app.setup.ts parses this one
// route itself, or the body would arrive empty.

import { Body, Controller, ForbiddenException, HttpCode, Post } from '@nestjs/common';
import { AlertsService } from './alerts.service';
import {
  certificateFetcher,
  type GetCertificate,
  isFromAmazon,
  type SnsMessage,
} from './alerts.sns';

/** The path Amazon posts to. app.setup.ts needs it too, for the body parser. */
export const SNS_EVENTS_PATH = '/sns/events';

@Controller('sns')
export class AlertsController {
  private readonly getCertificate: GetCertificate = certificateFetcher();

  constructor(private readonly alerts: AlertsService) {}

  /**
   * 200 means "it arrived": Amazon sends anything else again later. A refused
   * signature is the one case worth a 403, and a real message never gets one.
   */
  @Post('events')
  @HttpCode(200)
  async events(@Body() message: SnsMessage): Promise<{ ok: true }> {
    if (!message?.Type || !(await isFromAmazon(message, this.getCertificate))) {
      throw new ForbiddenException({
        code: 'NOT_FROM_SNS',
        message: 'That message was not signed by Amazon.',
      });
    }
    await this.alerts.receive(message);
    return { ok: true };
  }
}
