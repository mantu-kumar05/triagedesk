const test = require('node:test');
const assert = require('node:assert/strict');
const { canTransition, canChangeStatus } = require('../src/services/transitions');

const lead = { _id: 'L1', role: 'lead' };
const asha = { _id: 'A1', role: 'member' };
const ravi = { _id: 'R1', role: 'member' };

test('valid status flow', () => {
  assert.equal(canTransition('open', 'in_progress'), true);
  assert.equal(canTransition('in_progress', 'resolved'), true);
  assert.equal(canTransition('resolved', 'closed'), true);
  assert.equal(canTransition('resolved', 'in_progress'), true); // reopen
});

test('invalid jumps are rejected', () => {
  assert.equal(canTransition('open', 'resolved'), false);
  assert.equal(canTransition('open', 'closed'), false);
  assert.equal(canTransition('closed', 'open'), false);
  assert.equal(canTransition('in_progress', 'closed'), false);
});

test('a lead may change any status', () => {
  assert.equal(canChangeStatus(lead, { assignee: 'A1', status: 'in_progress' }, 'resolved'), true);
  assert.equal(canChangeStatus(lead, { assignee: 'A1', status: 'resolved' }, 'closed'), true);
});

test('the assignee may change status, but not close', () => {
  const issue = { assignee: 'A1', status: 'in_progress' };
  assert.equal(canChangeStatus(asha, issue, 'resolved'), true);
  assert.equal(canChangeStatus(asha, { assignee: 'A1', status: 'resolved' }, 'closed'), false);
});

test('another member cannot touch an assigned issue', () => {
  assert.equal(canChangeStatus(ravi, { assignee: 'A1', status: 'in_progress' }, 'resolved'), false);
});

test('any member may pick up an unassigned open issue', () => {
  assert.equal(canChangeStatus(ravi, { assignee: null, status: 'open' }, 'in_progress'), true);
  assert.equal(canChangeStatus(ravi, { assignee: null, status: 'in_progress' }, 'resolved'), false);
});
