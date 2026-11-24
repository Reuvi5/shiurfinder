// The save request's rules (FR-11): only "This date" or "Every week".

import { describe, expect, it } from 'vitest';
import { saveSchema } from '../schedule.validation';

describe('FR-11 save request', () => {
  it('accepts "this date" and "every week"', () => {
    expect(saveSchema.parse({ scope: 'ONE_DATE' })).toEqual({ scope: 'ONE_DATE' });
    expect(saveSchema.parse({ scope: 'EVERY_WEEK' })).toEqual({ scope: 'EVERY_WEEK' });
  });

  it('refuses anything else, or nothing', () => {
    expect(saveSchema.safeParse({ scope: 'every_week' }).success).toBe(false);
    expect(saveSchema.safeParse({ scope: 'FOREVER' }).success).toBe(false);
    expect(saveSchema.safeParse({}).success).toBe(false);
  });
});
