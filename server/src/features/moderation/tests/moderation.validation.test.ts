// What a moderator can send with a rejection (FR-23).

import { describe, expect, it } from 'vitest';
import { rejectionSchema } from '../moderation.validation';

describe('FR-23 a rejection', () => {
  it('takes no reason, and treats an empty one as none', () => {
    expect(rejectionSchema.parse({})).toEqual({});
    expect(rejectionSchema.parse({ reason: '   ' }).reason).toBeUndefined();
  });

  it('takes a reason up to 500 characters, trimmed', () => {
    expect(rejectionSchema.parse({ reason: '  No such shul  ' }).reason).toBe('No such shul');
    expect(rejectionSchema.safeParse({ reason: 'x'.repeat(500) }).success).toBe(true);
    expect(rejectionSchema.safeParse({ reason: 'x'.repeat(501) }).success).toBe(false);
  });

  it('turns down anything else', () => {
    expect(rejectionSchema.safeParse({ reason: 'x', ban: true }).success).toBe(false);
  });
});
