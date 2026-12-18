// What an invitation may contain (FR-18, Input: the invitee's email).

import { describe, expect, it } from 'vitest';
import { newInviteSchema } from '../team.validation';

const parse = (body: unknown) => newInviteSchema.safeParse(body);

describe('FR-18 an invitation', () => {
  it('takes an email, trimmed and lowercased so one person is one invite', () => {
    expect(newInviteSchema.parse({ email: '  Dovid@Example.COM ' })).toEqual({
      email: 'dovid@example.com',
    });
  });

  it('turns down a missing, empty or broken email', () => {
    expect(parse({}).success).toBe(false);
    expect(parse({ email: '' }).success).toBe(false);
    expect(parse({ email: 'dovid' }).success).toBe(false);
    expect(parse({ email: 'dovid@' }).success).toBe(false);
  });

  it("can't choose a role: invitations are always for a delegate", () => {
    expect(parse({ email: 'd@example.com', role: 'ADMIN' }).success).toBe(false);
  });
});
