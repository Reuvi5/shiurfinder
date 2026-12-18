// The /join page's address (FR-18): reading the token from the invitation's
// link, and the address to come back to after signing in.

import { describe, expect, it } from 'vitest';
import { safeRedirect } from '../../account/account.search';
import { joinPath, parseJoinSearch } from '../team.search';

describe('FR-18 the /join link', () => {
  it('reads the token', () => {
    expect(parseJoinSearch({ token: 'abc-123_x' })).toEqual({ token: 'abc-123_x' });
  });

  it('ignores a missing, empty or broken token', () => {
    expect(parseJoinSearch({})).toEqual({ token: undefined });
    expect(parseJoinSearch({ token: '' })).toEqual({ token: undefined });
    expect(parseJoinSearch({ token: ['a', 'b'] })).toEqual({ token: undefined });
    expect(parseJoinSearch({ token: 42 })).toEqual({ token: undefined });
  });

  it('comes back to the same invitation after signing in or signing up', () => {
    const path = joinPath('abc+/=');
    expect(path).toBe('/join?token=abc%2B%2F%3D');
    // Sign-in only follows a redirect on our own site; this one is kept whole.
    expect(safeRedirect(path)).toBe(path);
    expect(
      parseJoinSearch(Object.fromEntries(new URL(path, 'http://x.test').searchParams)),
    ).toEqual({ token: 'abc+/=' });
  });
});
