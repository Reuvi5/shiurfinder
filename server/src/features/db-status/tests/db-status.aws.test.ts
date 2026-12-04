// rdsTarget: which AWS database (and region) DATABASE_URL points at, if any.

import { describe, expect, it } from 'vitest';
import { rdsTarget } from '../db-status.aws';

describe('rdsTarget', () => {
  it('reads the name and region from the shared AWS address', () => {
    const url =
      'postgresql://user:pass@shiurfinder-db.c2hk8ucusgbx.us-east-1.rds.amazonaws.com:5432/shiurfinder?schema=public&sslmode=require';

    expect(rdsTarget(url)).toEqual({ instanceId: 'shiurfinder-db', region: 'us-east-1' });
  });

  it('reads another region', () => {
    const url = 'postgresql://u:p@other.abc123.eu-west-2.rds.amazonaws.com/db';

    expect(rdsTarget(url)).toEqual({ instanceId: 'other', region: 'eu-west-2' });
  });

  it.each([
    ['the local database', 'postgresql://u:p@localhost:5432/shiurfinder'],
    ['an address that only looks like AWS', 'postgresql://u:p@x.rds.amazonaws.com.evil.test/db'],
    ['nothing', undefined],
    ['empty', ''],
    ['not an address', 'not a url'],
  ])('is null for %s', (_name, url) => {
    expect(rdsTarget(url)).toBeNull();
  });
});
