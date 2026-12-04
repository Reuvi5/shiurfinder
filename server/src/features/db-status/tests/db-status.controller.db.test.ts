// /db-status through the whole server, on the local test database. AWS is
// never called here: the test database is on localhost (NOT_RDS).

import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestApp } from '../../../core/testing/test-app';

let app: INestApplication;
const savedKey = process.env.DB_ADMIN_KEY;

beforeAll(async () => {
  delete process.env.DB_ADMIN_KEY;
  app = await startTestApp();
});

afterAll(async () => {
  await app.close();
  if (savedKey !== undefined) process.env.DB_ADMIN_KEY = savedKey;
});

describe('GET /db-status', () => {
  it('reports the local database as reachable and not on AWS', async () => {
    const response = await request(app.getHttpServer()).get('/db-status').expect(200);

    expect(response.body).toEqual({
      reachable: true,
      instanceId: null,
      awsState: null,
      problem: 'NOT_RDS',
      canStart: false,
    });
  });
});

describe('POST /db-status/start', () => {
  it('refuses a request with no key', async () => {
    await request(app.getHttpServer()).post('/db-status/start').send({}).expect(400);
  });

  it('refuses every key when DB_ADMIN_KEY is not set', async () => {
    const response = await request(app.getHttpServer())
      .post('/db-status/start')
      .send({ key: 'anything' })
      .expect(403);

    expect(response.body.code).toBe('NO_ADMIN_KEY');
  });
});
