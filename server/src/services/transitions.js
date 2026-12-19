// Which status changes are allowed, and who may make them. Pure functions.

const ALLOWED = {
  open: ['in_progress'],
  in_progress: ['resolved', 'open'],
  resolved: ['closed', 'in_progress'], // in_progress here means "reopened"
  closed: [],
};

const canTransition = (from, to) => (ALLOWED[from] || []).includes(to);

/**
 * Can this user move this issue to `to`?
 *  - A lead can always do it.
 *  - The assignee can do it.
 *  - Any member can pick up an UNASSIGNED open issue (and becomes the assignee).
 * Only a lead can close an issue.
 */
function canChangeStatus(user, issue, to) {
  if (user.role === 'lead') return true;
  if (to === 'closed') return false;
  if (issue.assignee && String(issue.assignee) === String(user._id)) return true;
  return !issue.assignee && issue.status === 'open' && to === 'in_progress';
}

module.exports = { ALLOWED, canTransition, canChangeStatus };
