const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const Issue = require('../models/Issue');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { dueAtFor, slaStatus, hoursLeft } = require('../services/sla');
const { canTransition, canChangeStatus } = require('../services/transitions');
const { ApiError, asyncHandler } = require('../utils/apiError');

const router = express.Router();
router.use(requireAuth);

const SEVERITY = z.enum(['critical', 'high', 'medium', 'low']);
const STATUS = z.enum(['open', 'in_progress', 'resolved', 'closed']);
const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const createSchema = z.object({
  title: z.string().trim().min(3, 'Title is too short').max(120),
  description: z.string().trim().max(2000).optional(),
  severity: SEVERITY,
  assignee: objectId.nullable().optional(),
});
const updateSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  severity: SEVERITY.optional(),
  assignee: objectId.nullable().optional(),
});
const listSchema = z.object({
  status: STATUS.optional(),
  severity: SEVERITY.optional(),
  assignee: z.union([objectId, z.literal('none')]).optional(),
  sla: z.enum(['on_track', 'at_risk', 'breached', 'met', 'missed']).optional(),
  q: z.string().trim().max(80).optional(),
});

// Add the derived SLA fields the UI needs.
const present = (issue) => {
  const o = issue.toObject ? issue.toObject() : issue;
  return { ...o, sla: slaStatus(o), hoursLeft: hoursLeft(o) };
};
const populate = (q) => q.populate('reporter', 'name').populate('assignee', 'name').populate('comments.author', 'name').populate('history.by', 'name');

const log = (issue, userId, action, detail = '') => issue.history.push({ by: userId, action, detail });

async function assertUserExists(id) {
  if (id && !(await User.exists({ _id: id }))) throw new ApiError(400, 'Assignee does not exist');
}

router.get('/', asyncHandler(async (req, res) => {
  const f = listSchema.parse(req.query);
  const filter = {};
  if (f.status) filter.status = f.status;
  if (f.severity) filter.severity = f.severity;
  if (f.assignee) filter.assignee = f.assignee === 'none' ? null : f.assignee;
  if (f.q) filter.title = { $regex: f.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };

  let issues = await populate(Issue.find(filter).sort({ dueAt: 1 }).limit(500));
  issues = issues.map(present);
  // SLA state depends on "now", so it is filtered after loading.
  if (f.sla) issues = issues.filter((i) => i.sla === f.sla);
  res.json({ issues });
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = createSchema.parse(req.body);
  if (data.assignee && req.user.role !== 'lead') {
    throw new ApiError(403, 'Only a lead can assign an issue');
  }
  await assertUserExists(data.assignee);

  const now = new Date();
  const issue = new Issue({
    title: data.title,
    description: data.description || '',
    severity: data.severity,
    reporter: req.user._id,
    assignee: data.assignee || null,
    dueAt: dueAtFor(data.severity, now),
  });
  log(issue, req.user._id, 'created', `severity ${data.severity}`);
  await issue.save();
  res.status(201).json({ issue: present(await populate(Issue.findById(issue._id))) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const issue = await populate(Issue.findById(req.params.id));
  if (!issue) throw new ApiError(404, 'Issue not found');
  res.json({ issue: present(issue) });
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const data = updateSchema.parse(req.body);
  const issue = await Issue.findById(req.params.id);
  if (!issue) throw new ApiError(404, 'Issue not found');

  const isLead = req.user.role === 'lead';
  if ((data.severity !== undefined || data.assignee !== undefined) && !isLead) {
    throw new ApiError(403, 'Only a lead can change severity or assignee');
  }
  if (issue.status === 'closed') throw new ApiError(409, 'A closed issue cannot be edited');

  if (data.title !== undefined) issue.title = data.title;
  if (data.description !== undefined) issue.description = data.description;

  if (data.severity !== undefined && data.severity !== issue.severity) {
    log(issue, req.user._id, 'severity changed', `${issue.severity} -> ${data.severity}`);
    issue.severity = data.severity;
    // A new severity means a new deadline, still counted from creation.
    issue.dueAt = dueAtFor(data.severity, issue.createdAt);
  }
  if (data.assignee !== undefined) {
    await assertUserExists(data.assignee);
    log(issue, req.user._id, 'assigned', data.assignee ? `to ${(await User.findById(data.assignee)).name}` : 'unassigned');
    issue.assignee = data.assignee;
  }
  await issue.save();
  res.json({ issue: present(await populate(Issue.findById(issue._id))) });
}));

router.post('/:id/status', asyncHandler(async (req, res) => {
  const { status } = z.object({ status: STATUS }).parse(req.body);
  const issue = await Issue.findById(req.params.id);
  if (!issue) throw new ApiError(404, 'Issue not found');

  if (!canTransition(issue.status, status)) {
    throw new ApiError(409, `Cannot move an issue from ${issue.status} to ${status}`);
  }
  if (!canChangeStatus(req.user, issue, status)) {
    throw new ApiError(403, 'You are not allowed to make this change');
  }

  const from = issue.status;
  const set = { status };
  if (status === 'in_progress' && !issue.assignee) set.assignee = req.user._id; // picking it up
  if (status === 'resolved') set.resolvedAt = new Date();
  if (from === 'resolved' && status === 'in_progress') set.resolvedAt = null; // reopened

  const filter = { _id: issue._id, status: from };
  if (status === 'in_progress' && !issue.assignee) filter.assignee = null;

  const updated = await Issue.findOneAndUpdate(
    filter,
    {
      $set: set,
      $push: {
        history: {
          by: req.user._id,
          action: 'status changed',
          detail: `${from} -> ${status}`,
        },
      },
    },
    { new: true, runValidators: true }
  );
  if (!updated) {
    throw new ApiError(409, 'Issue status changed while your request was in progress');
  }
  res.json({ issue: present(await populate(Issue.findById(updated._id))) });
}));

router.post('/:id/comments', asyncHandler(async (req, res) => {
  const { text } = z.object({ text: z.string().trim().min(1, 'Comment cannot be empty').max(1000) }).parse(req.body);
  const issue = await Issue.findById(req.params.id);
  if (!issue) throw new ApiError(404, 'Issue not found');
  issue.comments.push({ author: req.user._id, text });
  log(issue, req.user._id, 'commented');
  await issue.save();
  res.status(201).json({ issue: present(await populate(Issue.findById(issue._id))) });
}));

module.exports = router;
