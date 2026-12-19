const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, required: true, trim: true, maxlength: 1000 },
  createdAt: { type: Date, default: Date.now },
}, { _id: true });

// Audit trail: who did what, and when.
const historySchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true },
  detail: { type: String, default: '' },
}, { _id: false });

const issueSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  severity: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  // The SLA deadline, calculated from severity (see services/sla.js).
  dueAt: { type: Date, required: true },
  resolvedAt: { type: Date, default: null },
  comments: [commentSchema],
  history: [historySchema],
}, { timestamps: true });

issueSchema.index({ status: 1, severity: 1 });
issueSchema.index({ dueAt: 1 });

module.exports = mongoose.model('Issue', issueSchema);
