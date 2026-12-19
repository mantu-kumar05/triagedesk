// Full API tests against a real (in-memory) MongoDB: `npm test`
// The first run downloads a MongoDB binary, so it needs internet access.
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { createApp } = require('../src/app');
const Issue = require('../src/models/Issue');

let mongod, app, lead, asha, ravi, issueId;
const auth = (u) => ({ Authorization: `Bearer ${u.token}` });

async function register(name, email) {
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'password123' });
  assert.equal(res.status, 201);
  return { ...res.body.user, token: res.body.token };
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  app = createApp();
  lead = await register('Lead', 'lead@test.io');   // first account becomes the lead
  asha = await register('Asha', 'asha@test.io');
  ravi = await register('Ravi', 'ravi@test.io');
});

test.after(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});

test('first user is the lead, later users are members', () => {
  assert.equal(lead.role, 'lead');
  assert.equal(asha.role, 'member');
});

test('duplicate email is rejected', async () => {
  const res = await request(app).post('/api/auth/register').send({ name: 'Dup', email: 'asha@test.io', password: 'password123' });
  assert.equal(res.status, 409);
});

test('creating an issue sets the SLA deadline from severity', async () => {
  const res = await request(app).post('/api/issues').set(auth(asha)).send({ title: 'Checkout crashes', severity: 'critical' });
  assert.equal(res.status, 201);
  issueId = res.body.issue._id;
  const hours = (new Date(res.body.issue.dueAt) - new Date(res.body.issue.createdAt)) / 3600000;
  assert.equal(Math.round(hours), 4);
  assert.equal(res.body.issue.sla, 'on_track');
});

test('validation: title and severity are required', async () => {
  const res = await request(app).post('/api/issues').set(auth(asha)).send({ title: 'x', severity: 'urgent' });
  assert.equal(res.status, 400);
});

test('creating an issue without a title is rejected', async () => {
  const res = await request(app).post('/api/issues').set(auth(asha)).send({ severity: 'high' });
  assert.equal(res.status, 400);
});

test('creating an issue with an invalid severity is rejected', async () => {
  const res = await request(app).post('/api/issues').set(auth(asha)).send({ title: 'Valid title', severity: 'urgent' });
  assert.equal(res.status, 400);
});

test('updating an issue with an invalid status is rejected', async () => {
  const res = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'waiting' });
  assert.equal(res.status, 400);
});

test('protected API access without authentication is rejected', async () => {
  const res = await request(app).get('/api/issues');
  assert.equal(res.status, 401);
});

test('a member cannot assign; a lead can', async () => {
  const denied = await request(app).patch(`/api/issues/${issueId}`).set(auth(asha)).send({ assignee: ravi.id });
  assert.equal(denied.status, 403);
  const ok = await request(app).patch(`/api/issues/${issueId}`).set(auth(lead)).send({ assignee: ravi.id });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.issue.assignee.name, 'Ravi');
});

test('only the assignee (or lead) can move an assigned issue', async () => {
  const denied = await request(app).post(`/api/issues/${issueId}/status`).set(auth(asha)).send({ status: 'in_progress' });
  assert.equal(denied.status, 403);
  const ok = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'in_progress' });
  assert.equal(ok.status, 200);
});

test('invalid status jumps are rejected', async () => {
  const res = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'closed' });
  assert.equal(res.status, 409);
});

test('a member picking up an unassigned issue becomes its assignee', async () => {
  const created = await request(app).post('/api/issues').set(auth(lead)).send({ title: 'Typo on footer', severity: 'low' });
  const res = await request(app).post(`/api/issues/${created.body.issue._id}/status`).set(auth(asha)).send({ status: 'in_progress' });
  assert.equal(res.body.issue.assignee.name, 'Asha');
});

test('a pickup cannot overwrite a lead assignment made before the atomic update', async () => {
  const created = await request(app).post('/api/issues').set(auth(lead)).send({ title: 'Lead assignment race', severity: 'medium' });
  const id = created.body.issue._id;
  const originalFindOneAndUpdate = Issue.findOneAndUpdate;
  let leadAssignment;

  Issue.findOneAndUpdate = async function (...args) {
    Issue.findOneAndUpdate = originalFindOneAndUpdate;
    leadAssignment = await request(app).patch(`/api/issues/${id}`).set(auth(lead)).send({ assignee: ravi.id });
    return originalFindOneAndUpdate.apply(this, args);
  };

  let pickup;
  try {
    pickup = await request(app).post(`/api/issues/${id}/status`).set(auth(asha)).send({ status: 'in_progress' });
  } finally {
    Issue.findOneAndUpdate = originalFindOneAndUpdate;
  }

  assert.equal(leadAssignment.status, 200);
  assert.equal(pickup.status, 409);
  const saved = await Issue.findById(id);
  assert.equal(String(saved.assignee), ravi.id);
  assert.equal(saved.status, 'open');
});

test('only one member can pick up an unassigned issue at the same time', async () => {
  const created = await request(app).post('/api/issues').set(auth(lead)).send({ title: 'Concurrent pickup', severity: 'medium' });
  const issueId = created.body.issue._id;

  const results = await Promise.all([
    request(app).post(`/api/issues/${issueId}/status`).set(auth(asha)).send({ status: 'in_progress' }),
    request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'in_progress' }),
  ]);

  assert.deepEqual(results.map((res) => res.status).sort(), [200, 409]);
  const saved = await Issue.findById(issueId);
  assert.ok(saved.assignee);
  assert.equal(saved.status, 'in_progress');
});

test('comments are saved with the author and appear in history', async () => {
  const res = await request(app).post(`/api/issues/${issueId}/comments`).set(auth(ravi)).send({ text: 'Reproduced locally' });
  assert.equal(res.status, 201);
  assert.equal(res.body.issue.comments[0].author.name, 'Ravi');
  assert.ok(res.body.issue.history.some((h) => h.action === 'commented'));
  const empty = await request(app).post(`/api/issues/${issueId}/comments`).set(auth(ravi)).send({ text: '  ' });
  assert.equal(empty.status, 400);
});

test('resolving records resolvedAt; only a lead can close; reopening clears it', async () => {
  const resolved = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'resolved' });
  assert.equal(resolved.body.issue.sla, 'met');
  assert.ok(resolved.body.issue.resolvedAt);

  const denied = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'closed' });
  assert.equal(denied.status, 403);

  const reopened = await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'in_progress' });
  assert.equal(reopened.body.issue.resolvedAt, null);

  await request(app).post(`/api/issues/${issueId}/status`).set(auth(ravi)).send({ status: 'resolved' });
  const closed = await request(app).post(`/api/issues/${issueId}/status`).set(auth(lead)).send({ status: 'closed' });
  assert.equal(closed.status, 200);

  const edit = await request(app).patch(`/api/issues/${issueId}`).set(auth(lead)).send({ title: 'New title' });
  assert.equal(edit.status, 409); // closed issues are read-only
});

test('changing severity recalculates the deadline', async () => {
  const c = await request(app).post('/api/issues').set(auth(asha)).send({ title: 'Slow report page', severity: 'low' });
  const res = await request(app).patch(`/api/issues/${c.body.issue._id}`).set(auth(lead)).send({ severity: 'critical' });
  const hours = (new Date(res.body.issue.dueAt) - new Date(res.body.issue.createdAt)) / 3600000;
  assert.equal(Math.round(hours), 4);
});

test('list filters by sla: an old unresolved critical issue is breached', async () => {
  const old = new Date(Date.now() - 10 * 3600000);
  await Issue.collection.insertOne({
    title: 'Ancient outage', severity: 'critical', status: 'open', reporter: new mongoose.Types.ObjectId(lead.id),
    createdAt: old, updatedAt: old, dueAt: new Date(old.getTime() + 4 * 3600000), comments: [], history: [],
  });
  const res = await request(app).get('/api/issues?sla=breached').set(auth(lead));
  assert.equal(res.status, 200);
  assert.ok(res.body.issues.some((i) => i.title === 'Ancient outage'));
  assert.ok(res.body.issues.every((i) => i.sla === 'breached'));
});

test('list can filter by assignee none and search by title', async () => {
  const none = await request(app).get('/api/issues?assignee=none').set(auth(lead));
  assert.ok(none.body.issues.every((i) => i.assignee === null));
  const q = await request(app).get('/api/issues?q=footer').set(auth(lead));
  assert.equal(q.body.issues.length, 1);
});

test('bad ids and filters give clean 400 errors', async () => {
  assert.equal((await request(app).get('/api/issues/abc').set(auth(lead))).status, 400);
  assert.equal((await request(app).get('/api/issues?status=weird').set(auth(lead))).status, 400);
});

test('stats report counts, SLA numbers and resolution time', async () => {
  const res = await request(app).get('/api/stats').set(auth(lead));
  assert.equal(res.status, 200);
  assert.ok(res.body.byStatus.closed >= 1);
  assert.ok(res.body.sla.breached >= 1);
  assert.equal(res.body.slaMetPercent, 100);
});
