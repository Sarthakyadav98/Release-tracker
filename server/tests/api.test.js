const request = require('supertest');
const app = require('../src/app');
const { connectTestDb, clearDb, disconnectTestDb } = require('./helpers');

beforeAll(connectTestDb);
afterEach(clearDb);
afterAll(disconnectTestDb);

const api = request(app);

async function createService(name = 'auth-api') {
  const res = await api.post('/api/services').send({ name, team: 'platform' });
  expect(res.status).toBe(201);
  return res.body._id;
}

function deploy(service, environment, version, status = 'success') {
  return api.post('/api/deployments').send({ service, environment, version, status, deployedBy: 'tester' });
}

describe('services', () => {
  test('rejects an invalid body with field-level details', async () => {
    const res = await api.post('/api/services').send({ name: 'Bad Name!', team: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'team']));
  });

  test('rejects a duplicate service name with 409', async () => {
    await createService('auth-api');
    const res = await api.post('/api/services').send({ name: 'AUTH-API', team: 'platform' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });
});

describe('recording deployments', () => {
  test('400 for a malformed service id, 404 for an unknown one', async () => {
    const bad = await deploy('not-an-id', 'dev', '1.0.0');
    expect(bad.status).toBe(400);

    const unknown = await deploy('507f1f77bcf86cd799439011', 'dev', '1.0.0');
    expect(unknown.status).toBe(404);
  });

  test('promotion gate: production needs the same version to succeed in staging first', async () => {
    const service = await createService();

    const blocked = await deploy(service, 'production', '1.0.0');
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('PROMOTION_BLOCKED');

    expect((await deploy(service, 'staging', '1.0.0')).status).toBe(201);
    // "v1.0.0" is the same version as "1.0.0".
    const allowed = await deploy(service, 'production', 'v1.0.0');
    expect(allowed.status).toBe(201);
    expect(allowed.body.version).toBe('1.0.0');
  });
});

describe('overview', () => {
  test('a newer failed deployment does not change what is live', async () => {
    const service = await createService();
    await deploy(service, 'staging', '1.0.0', 'success');
    await deploy(service, 'staging', '1.1.0', 'failed');

    const res = await api.get('/api/overview');
    expect(res.status).toBe(200);
    const row = res.body.items.find((item) => String(item.service._id) === service);
    expect(row.staging.version).toBe('1.0.0');
    expect(row.dev).toBeNull();
  });
});

describe('rollback', () => {
  test('only targets an earlier successful version, and then becomes what is live', async () => {
    const service = await createService();
    await deploy(service, 'dev', '1.0.0');
    await deploy(service, 'dev', '2.0.0');
    const body = { service, environment: 'dev', deployedBy: 'tester' };

    const neverDeployed = await api.post('/api/deployments/rollback').send({ ...body, targetVersion: '9.9.9' });
    expect(neverDeployed.status).toBe(422);

    const alreadyLive = await api.post('/api/deployments/rollback').send({ ...body, targetVersion: '2.0.0' });
    expect(alreadyLive.status).toBe(422);

    const ok = await api.post('/api/deployments/rollback').send({ ...body, targetVersion: '1.0.0' });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ type: 'rollback', rollbackFrom: '2.0.0', version: '1.0.0' });

    const overview = await api.get('/api/overview');
    expect(overview.body.items[0].dev).toMatchObject({ version: '1.0.0', type: 'rollback' });
  });
});

describe('status changes', () => {
  test('only an in_progress deployment can be closed, and only once', async () => {
    const service = await createService();
    const created = await deploy(service, 'dev', '1.0.0', 'in_progress');

    const first = await api.patch(`/api/deployments/${created.body._id}/status`).send({ status: 'success' });
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('success');

    const second = await api.patch(`/api/deployments/${created.body._id}/status`).send({ status: 'failed' });
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });
});

describe('errors', () => {
  test('an oversized body is a 413 client error, not a 500', async () => {
    const res = await api
      .post('/api/deployments')
      .set('Content-Type', 'application/json')
      .send(`{"notes":"${'x'.repeat(200000)}"}`);
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('INVALID_REQUEST_BODY');
  });

  test('unknown routes return the standard 404 shape', async () => {
    const res = await api.get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route GET /api/nope not found' } });
  });
});
