const express = require('express');
const Issue = require('../models/Issue');
const { requireAuth } = require('../middleware/auth');
const { slaStatus } = require('../services/sla');
const { asyncHandler } = require('../utils/apiError');

const router = express.Router();
router.use(requireAuth);

// Numbers for the dashboard header.
router.get('/', asyncHandler(async (req, res) => {
  const [byStatus, bySeverity, resolvedStats, unresolved] = await Promise.all([
    Issue.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Issue.aggregate([{ $match: { status: { $in: ['open', 'in_progress'] } } }, { $group: { _id: '$severity', count: { $sum: 1 } } }]),
    // Average hours to resolve, and how many were resolved on time.
    Issue.aggregate([
      { $match: { resolvedAt: { $ne: null } } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          onTime: { $sum: { $cond: [{ $lte: ['$resolvedAt', '$dueAt'] }, 1, 0] } },
          avgMs: { $avg: { $subtract: ['$resolvedAt', '$createdAt'] } },
        },
      },
    ]),
    Issue.find({ status: { $in: ['open', 'in_progress'] } }).select('dueAt createdAt resolvedAt'),
  ]);

  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.count]));
  const r = resolvedStats[0];
  const sla = { on_track: 0, at_risk: 0, breached: 0 };
  unresolved.forEach((i) => { sla[slaStatus(i)] += 1; });

  res.json({
    byStatus: toMap(byStatus),
    activeBySeverity: toMap(bySeverity),
    sla,
    resolved: r ? r.total : 0,
    slaMetPercent: r ? Math.round((r.onTime / r.total) * 1000) / 10 : null,
    avgResolutionHours: r ? Math.round((r.avgMs / 3600000) * 10) / 10 : null,
  });
}));

module.exports = router;
