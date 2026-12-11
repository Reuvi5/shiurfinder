// The rules for what a moderator sends (FR-23).

import { z } from 'zod';

/** POST /moderation/requests/:id/reject. The reason is optional and goes in the email. */
export const rejectionSchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(500)
      .optional()
      // "" from an empty box means no reason.
      .transform((value) => value || undefined),
  })
  .strict();

export type RejectionInput = z.infer<typeof rejectionSchema>;
