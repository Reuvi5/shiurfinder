// What a publisher request may contain (FR-17, Input).

import { describe, expect, it } from 'vitest';
import { publisherRequestSchema } from '../publisher-requests.validation';

const SHUL = {
  type: 'SHUL',
  name: 'Beth Aaron',
  address: '950 Queen Anne Rd, Teaneck, NJ 07666',
  lat: 40.89,
  lng: -74.01,
  contact: '201-555-0100',
};
const RAV = { type: 'MAGGID_SHIUR', name: 'Rabbi Dovid Cohen', contact: 'rdc@example.com' };

const parse = (body: unknown) => publisherRequestSchema.safeParse(body);

describe('FR-17 a shul request', () => {
  it('needs a name, an address with its map point, and a contact', () => {
    expect(parse(SHUL).success).toBe(true);
    for (const field of ['name', 'address', 'lat', 'lng', 'contact']) {
      const { [field]: _left, ...missing } = SHUL as Record<string, unknown>;
      expect(parse(missing).success).toBe(false);
    }
  });

  it('turns down a point off the map', () => {
    expect(parse({ ...SHUL, lat: 90.1 }).success).toBe(false);
    expect(parse({ ...SHUL, lng: -180.1 }).success).toBe(false);
    expect(parse({ ...SHUL, lat: 90, lng: -180 }).success).toBe(true);
  });

  it('needs a contact a moderator can check: 5 to 200 characters', () => {
    expect(parse({ ...SHUL, contact: '1234' }).success).toBe(false);
    expect(parse({ ...SHUL, contact: '12345' }).success).toBe(true);
    expect(parse({ ...SHUL, contact: 'x'.repeat(201) }).success).toBe(false);
  });

  it('turns down a blank name and one over 80 characters', () => {
    expect(parse({ ...SHUL, name: '   ' }).success).toBe(false);
    expect(parse({ ...SHUL, name: 'x'.repeat(80) }).success).toBe(true);
    expect(parse({ ...SHUL, name: 'x'.repeat(81) }).success).toBe(false);
  });
});

describe('FR-17 a maggid shiur request', () => {
  it('needs a name and contact; the bio is optional, and empty means none', () => {
    expect(parse(RAV).success).toBe(true);
    const result = parse({ ...RAV, bio: '  ' });
    expect(result.success && result.data.type === 'MAGGID_SHIUR' && result.data.bio).toBe(
      undefined,
    );
  });

  it("can't sneak in a field it doesn't use, like a shul's map point or approval", () => {
    expect(parse({ ...RAV, lat: 40 }).success).toBe(false);
    expect(parse({ ...SHUL, approved: true }).success).toBe(false);
  });

  it('needs a type of SHUL or MAGGID_SHIUR', () => {
    expect(parse({ ...RAV, type: 'MODERATOR' }).success).toBe(false);
  });
});
