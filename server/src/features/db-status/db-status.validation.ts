// The rules for the Start button's request. Whether the key is right is
// checked in db-status.service.ts.

import { z } from 'zod';

/** POST /db-status/start */
export const startDatabaseSchema = z.object({
  key: z.string().min(1).max(200),
});

export type StartDatabaseInput = z.infer<typeof startDatabaseSchema>;
