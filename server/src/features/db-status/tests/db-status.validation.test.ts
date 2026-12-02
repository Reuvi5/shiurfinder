// What the Start button's request may contain.

import { describe, expect, it } from 'vitest';
import { startDatabaseSchema } from '../db-status.validation';

describe('start database request', () => {
  it('accepts a key', () => {
    expect(startDatabaseSchema.safeParse({ key: 'abc' }).success).toBe(true);
  });

  it.each([
    ['no key', {}],
    ['an empty key', { key: '' }],
    ['a key over 200 characters', { key: 'x'.repeat(201) }],
    ['a key that isn’t text', { key: 123 }],
  ])('refuses %s', (_name, body) => {
    expect(startDatabaseSchema.safeParse(body).success).toBe(false);
  });

  it('accepts a key of exactly 200 characters', () => {
    expect(startDatabaseSchema.safeParse({ key: 'x'.repeat(200) }).success).toBe(true);
  });
});
