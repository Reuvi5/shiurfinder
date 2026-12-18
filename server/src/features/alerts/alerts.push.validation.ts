// What PUT /push/subscriptions may contain (FR-15).
//
// All three come from the browser's own subscription object. They're checked
// for shape only: what they mean is the browser's push service's business,
// and we never read them ourselves.

import { z } from 'zod';

export const pushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2000),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(200),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
