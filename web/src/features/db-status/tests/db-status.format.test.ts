// What /status says for each database state.

import type { DbStatus } from '@shiurfinder/shared';
import { describe, expect, it } from 'vitest';
import { describeStatus } from '../db-status.format';

/** An up AWS database, changed by `more`. */
function status(more: Partial<DbStatus>): DbStatus {
  return {
    reachable: true,
    instanceId: 'shiurfinder-db',
    awsState: 'available',
    problem: null,
    canStart: false,
    ...more,
  };
}

describe('database status words', () => {
  it('is green when the server can query it', () => {
    expect(describeStatus(status({}))).toEqual({
      tone: 'good',
      headline: 'The database is up',
      detail: null,
    });
  });

  it('says when it is the local database', () => {
    const summary = describeStatus(
      status({ instanceId: null, awsState: null, problem: 'NOT_RDS' }),
    );

    expect(summary.tone).toBe('good');
    expect(summary.detail).toBe('This is a local database, not the AWS one.');
  });

  it('is red and says to press Start when stopped', () => {
    const summary = describeStatus(
      status({ reachable: false, awsState: 'stopped', canStart: true }),
    );

    expect(summary.tone).toBe('bad');
    expect(summary.headline).toBe('The database is stopped');
    expect(summary.detail).toContain('Press Start');
  });

  it('says Start is off when stopped but there is no admin key', () => {
    const summary = describeStatus(status({ reachable: false, awsState: 'stopped' }));

    expect(summary.detail).toContain('DB_ADMIN_KEY');
  });

  it('is amber while starting, even if a query got through early', () => {
    const summary = describeStatus(status({ reachable: true, awsState: 'starting' }));

    expect(summary).toMatchObject({ tone: 'busy', headline: 'The database is starting' });
  });

  it('writes AWS states with dashes as words', () => {
    expect(describeStatus(status({ awsState: 'backing-up' })).headline).toBe(
      'The database is backing up',
    );
  });

  it('is amber and says to wait while stopping', () => {
    const summary = describeStatus(status({ reachable: false, awsState: 'stopping' }));

    expect(summary).toMatchObject({ tone: 'busy', headline: 'The database is stopping' });
  });

  it('points at the firewall when AWS says up but the server can’t reach it', () => {
    const summary = describeStatus(status({ reachable: false, awsState: 'available' }));

    expect(summary.tone).toBe('bad');
    expect(summary.detail).toContain('firewall');
  });

  it('shows any other AWS state as a problem', () => {
    const summary = describeStatus(status({ reachable: false, awsState: 'storage-full' }));

    expect(summary).toMatchObject({
      tone: 'bad',
      headline: 'AWS says the database is storage full',
    });
  });

  it.each([
    ['NO_KEYS', 'no AWS keys'],
    ['AWS_FAILED', 'RDS permission'],
    ['NOT_RDS', 'Docker'],
  ] as const)('explains %s when it can’t be reached', (problem, words) => {
    const summary = describeStatus(status({ reachable: false, awsState: null, problem }));

    expect(summary.headline).toBe("The server can't reach the database");
    expect(summary.detail).toContain(words);
  });

  it('has no detail when it can’t be reached and there is no known reason', () => {
    const summary = describeStatus(status({ reachable: false, awsState: null, problem: null }));

    expect(summary).toMatchObject({ tone: 'bad', detail: null });
  });
});
