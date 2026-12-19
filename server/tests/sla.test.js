// Unit tests for the SLA rules. No database needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const { SLA_HOURS, dueAtFor, slaStatus, hoursLeft } = require('../src/services/sla');

const H = 3600 * 1000;
const created = new Date('2026-01-01T00:00:00Z');
const at = (hours) => new Date(created.getTime() + hours * H);
const issue = (severity, extra = {}) => ({ createdAt: created, dueAt: dueAtFor(severity, created), resolvedAt: null, ...extra });

test('deadlines per severity', () => {
  assert.equal(SLA_HOURS.critical, 4);
  assert.deepEqual(dueAtFor('critical', created), at(4));
  assert.deepEqual(dueAtFor('high', created), at(24));
  assert.deepEqual(dueAtFor('medium', created), at(72));
  assert.deepEqual(dueAtFor('low', created), at(168));
});

test('critical issue deadline is exactly 4 hours after creation', () => {
  assert.deepEqual(dueAtFor('critical', created), at(4));
});

test('high issue deadline is exactly 24 hours after creation', () => {
  assert.deepEqual(dueAtFor('high', created), at(24));
});

test('medium issue deadline is exactly 72 hours after creation', () => {
  assert.deepEqual(dueAtFor('medium', created), at(72));
});

test('low issue deadline is exactly 168 hours after creation', () => {
  assert.deepEqual(dueAtFor('low', created), at(168));
});

test('unknown severity throws', () => {
  assert.throws(() => dueAtFor('urgent', created), /Unknown severity/);
});

test('on_track while more than 25% of the time is left', () => {
  assert.equal(slaStatus(issue('critical'), at(2)), 'on_track');   // 50% left
  assert.equal(slaStatus(issue('critical'), at(2.9)), 'on_track'); // 27.5% left
});

test('at_risk when 25% or less is left', () => {
  assert.equal(slaStatus(issue('critical'), at(3)), 'at_risk');    // exactly 25%
  assert.equal(slaStatus(issue('critical'), at(3.9)), 'at_risk');
});

test('breached once the deadline has passed', () => {
  assert.equal(slaStatus(issue('critical'), at(4)), 'at_risk');    // exactly on the deadline is not yet late
  assert.equal(slaStatus(issue('critical'), at(4.1)), 'breached');
});

test('resolved issues are met or missed, never breached', () => {
  assert.equal(slaStatus(issue('high', { resolvedAt: at(20) }), at(100)), 'met');
  assert.equal(slaStatus(issue('high', { resolvedAt: at(24) }), at(100)), 'met');     // on the deadline counts as met
  assert.equal(slaStatus(issue('high', { resolvedAt: at(30) }), at(100)), 'missed');
});

test('hoursLeft is positive, negative when late, and null when resolved', () => {
  assert.equal(hoursLeft(issue('critical'), at(1)), 3);
  assert.equal(hoursLeft(issue('critical'), at(6)), -2);
  assert.equal(hoursLeft(issue('critical', { resolvedAt: at(2) }), at(3)), null);
});
