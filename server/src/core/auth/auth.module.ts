// Makes login available to the whole server.
//
// @Global, like DatabaseModule: any feature can use SignedInGuard and
// @CurrentUser() without importing this module.

import { Global, Module } from '@nestjs/common';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { createAuth } from './auth.config';
import { accountEmails } from './auth.email';
import { AUTH, AuthService } from './auth.service';

@Global()
@Module({
  providers: [
    {
      provide: AUTH,
      // Users, sessions and passwords go in the User, Session and Account tables.
      // Emails go through SES once it's in .env, otherwise the console (auth.email.ts).
      // A new user also gets their own SNS topic for alerts (FR-15).
      useFactory: (prisma: PrismaService, alerts: NotificationsService) =>
        createAuth(
          prismaAdapter(prisma, { provider: 'postgresql' }),
          accountEmails(),
          async (userId, email) => {
            const snsTopicArn = await alerts.createTopicFor(userId, email);
            if (snsTopicArn) {
              await prisma.user.update({ where: { id: userId }, data: { snsTopicArn } });
            }
          },
        ),
      inject: [PrismaService, NotificationsService],
    },
    AuthService,
  ],
  exports: [AuthService],
})
export class AuthModule {}
