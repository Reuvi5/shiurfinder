// The rules for what a publisher request is allowed to contain (FR-17).
//
// Checks the shape only. How many requests someone already has waiting is
// checked in publisher-requests.service.ts, since that needs the database.

import { z } from 'zod';

const name = z.string().trim().min(1, 'Give the name').max(80);
/** A phone number, email or website a moderator can check (FR-23). */
const contact = z.string().trim().min(5, 'Give a phone number, email or website').max(200);

/** POST /publisher-requests */
export const publisherRequestSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('SHUL'),
      name,
      address: z.string().trim().min(1, 'Pick the shul’s address').max(200),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      contact,
    })
    .strict(),
  z
    .object({
      type: z.literal('MAGGID_SHIUR'),
      name,
      bio: z
        .string()
        .trim()
        .max(2000)
        .optional()
        // "" from an empty box means no bio.
        .transform((value) => value || undefined),
      contact,
    })
    .strict(),
]);

export type PublisherRequestInput = z.infer<typeof publisherRequestSchema>;
