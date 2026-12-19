// Pure functions (no database, no clock inside) so they are easy to test.

// How many hours a team has to RESOLVE an issue, by severity.
const SLA_HOURS = { critical: 4, high: 24, medium: 72, low: 168 };

const HOUR = 3600 * 1000;

// The deadline is counted from the moment the issue was created.
function dueAtFor(severity, createdAt) {
  const hours = SLA_HOURS[severity];
  if (!hours) throw new Error(`Unknown severity: ${severity}`);
  return new Date(new Date(createdAt).getTime() + hours * HOUR);
}

/**
 * The SLA state of an issue at a given moment.
 *   met       resolved on or before the deadline
 *   missed    resolved, but after the deadline
 *   breached  still unresolved and past the deadline
 *   at_risk   unresolved, 25% or less of the time window is left
 *   on_track  unresolved, more than 25% of the time is left
 */
function slaStatus(issue, now = new Date()) {
  const due = new Date(issue.dueAt).getTime();
  if (issue.resolvedAt) {
    return new Date(issue.resolvedAt).getTime() <= due ? 'met' : 'missed';
  }
  const t = new Date(now).getTime();
  if (t > due) return 'breached';
  const total = due - new Date(issue.createdAt).getTime();
  const left = due - t;
  return total > 0 && left / total <= 0.25 ? 'at_risk' : 'on_track';
}

// Hours left until the deadline (negative once breached). null when resolved.
function hoursLeft(issue, now = new Date()) {
  if (issue.resolvedAt) return null;
  const diff = new Date(issue.dueAt).getTime() - new Date(now).getTime();
  return Math.round((diff / HOUR) * 10) / 10;
}

module.exports = { SLA_HOURS, dueAtFor, slaStatus, hoursLeft };
