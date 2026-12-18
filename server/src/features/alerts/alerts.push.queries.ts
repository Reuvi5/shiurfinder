// The browsers each user has subscribed (FR-15). SQL only.

import { Injectable } from '@nestjs/common';
import type { BrowserSubscription } from '../../core/notifications/push';
import { PrismaService } from '../../core/database/prisma.service';
import type { PushSubscriptionInput } from './alerts.push.validation';

@Injectable()
export class PushQueries {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Remembers one browser. `endpoint` is unique, so subscribing twice from the
   * same browser updates it rather than adding a second row; the keys change
   * when a browser renews its subscription.
   */
  async save(userId: string, subscription: PushSubscriptionInput): Promise<void> {
    const { endpoint, p256dh, auth } = subscription;
    await this.prisma.pushSubscription.upsert({
      where: { endpoint },
      update: { userId, p256dh, auth },
      create: { userId, endpoint, p256dh, auth },
    });
  }

  /**
   * Forgets one browser. Scoped to the signed-in user, so nobody can
   * unsubscribe somebody else's browser by guessing its endpoint.
   */
  async remove(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  /** How many browsers this user has subscribed, for the account page. */
  async count(userId: string): Promise<number> {
    return this.prisma.pushSubscription.count({ where: { userId } });
  }

  /** Every browser belonging to each of these users, grouped by user. */
  async findForUsers(userIds: string[]): Promise<Map<string, BrowserSubscription[]>> {
    const byUser = new Map<string, BrowserSubscription[]>();
    if (userIds.length === 0) return byUser;
    const rows = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, endpoint: true, p256dh: true, auth: true },
    });
    for (const { userId, ...browser } of rows) {
      const kept = byUser.get(userId);
      if (kept) kept.push(browser);
      else byUser.set(userId, [browser]);
    }
    return byUser;
  }

  /** Removes browsers their push service says are gone, so they aren't tried again. */
  async removeGone(endpoints: string[]): Promise<void> {
    if (endpoints.length === 0) return;
    await this.prisma.pushSubscription.deleteMany({ where: { endpoint: { in: endpoints } } });
  }
}
