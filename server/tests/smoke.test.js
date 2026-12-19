// Checks that need NO database: routing, auth guard and input validation.
process.env.NODE_ENV = 'test';
const test = require('node:test');
const request = require('supertest');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { createApp } = require('../src/app');

const app = createApp();

function loadConfig(nodeEnv, jwtSecret) {
  const env = { ...process.env, NODE_ENV: nodeEnv };
  if (jwtSecret === undefined) delete env.JWT_SECRET;
  else env.JWT_SECRET = jwtSecret;
  const script = `const config = require(${JSON.stringify(require.resolve('../src/config'))}); if (!config.jwtSecret || (process.env.JWT_SECRET && config.jwtSecret !== process.env.JWT_SECRET)) process.exit(1);`;
  return spawnSync(process.execPath, ['-e', script], {
    cwd: path.resolve(__dirname, '../../client'),
    env,
    encoding: 'utf8',
  });
}

test('config allows its development-only JWT fallback', () => {
  assert.equal(loadConfig('development').status, 0);
});

test('config refuses production startup without JWT_SECRET', () => {
  assert.notEqual(loadConfig('production').status, 0);
});

test('config keeps an explicitly configured JWT_SECRET', () => {
  const result = loadConfig('production', 'test-configured-secret');
  assert.equal(result.status, 0);
});

test('health check works', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
});

test('unknown route gives a JSON 404', async () => {
  assert.equal((await request(app).get('/api/nope')).status, 404);
});

test('protected routes reject requests without a token', async () => {
  for (const path of ['/api/issues', '/api/stats', '/api/users']) {
    assert.equal((await request(app).get(path)).status, 401, path);
  }
});

test('a garbage token is rejected', async () => {
  const res = await request(app).get('/api/issues').set('Authorization', 'Bearer a.b.c');
  assert.equal(res.status, 401);
});

test('register validates input before touching the database', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'bad', password: '1' });
  assert.equal(res.status, 400);
  assert.ok(res.body.details.length >= 3);
});
