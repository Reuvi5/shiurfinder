// The rules for what a save request may contain (FR-11). Follows have no body:
// the publisher's id in the address is all they need.

import { z } from 'zod';

/** PUT /saves/:occurrenceId body, and DELETE /saves/:occurrenceId?scope=. */
export const saveSchema = z.object({
  scope: z.enum(['ONE_DATE', 'EVERY_WEEK']),
});

export type SaveInput = z.infer<typeof saveSchema>;
