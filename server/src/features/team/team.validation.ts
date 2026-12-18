// The rules for what a team request is allowed to contain (FR-18).

import { z } from 'zod';

/** POST /team/:publisherId/invites. Lowercase, so Dovid@x.com and dovid@x.com are one person. */
export const newInviteSchema = z
  .object({
    email: z.string().trim().toLowerCase().max(254).email('That email address is not valid.'),
  })
  .strict();

export type NewInviteInput = z.infer<typeof newInviteSchema>;
