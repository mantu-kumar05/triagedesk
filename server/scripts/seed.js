// Demo data: 1 lead, 2 members and issues in every SLA state. Run once: npm run seed
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../src/config');
const User = require('../src/models/User');
const Issue = require('../src/models/Issue');
const { dueAtFor } = require('../src/services/sla');

const HOUR = 3600 * 1000;
const ago = (h) => new Date(Date.now() - h * HOUR);

(async () => {
  await mongoose.connect(config.mongoUri);
  await Promise.all([User.deleteMany({}), Issue.deleteMany({})]);
  const hash = await bcrypt.hash('Password@123', 10);
  const [lead, asha, ravi] = await User.create([
    { name: 'Team Lead', email: 'lead@triagedesk.test', role: 'lead', passwordHash: hash },
    { name: 'Asha', email: 'asha@triagedesk.test', role: 'member', passwordHash: hash },
    { name: 'Ravi', email: 'ravi@triagedesk.test', role: 'member', passwordHash: hash },
  ]);

  const make = (title, severity, createdHoursAgo, extra = {}) => {
    const createdAt = ago(createdHoursAgo);
    return {
      title, severity, reporter: lead._id, createdAt, updatedAt: createdAt,
      dueAt: dueAtFor(severity, createdAt),
      history: [{ by: lead._id, action: 'created', at: createdAt, detail: `severity ${severity}` }],
      ...extra,
    };
  };

  await Issue.collection.insertMany([
    make('Payment page crashes on submit', 'critical', 5, { status: 'in_progress', assignee: asha._id }),   // breached (4h)
    make('Login fails for SSO users', 'critical', 3.5, { status: 'open' }),                                 // at risk
    make('Search returns stale results', 'high', 6, { status: 'in_progress', assignee: ravi._id }),         // on track
    make('Export button is misaligned on mobile', 'low', 20, { status: 'open' }),                           // on track
    make('Email notification sent twice', 'medium', 80, { status: 'open', assignee: ravi._id }),            // breached (72h)
    make('Wrong currency symbol on invoices', 'high', 10, { status: 'resolved', assignee: asha._id, resolvedAt: ago(2) }), // met
    make('Dashboard slow with 10k rows', 'critical', 12, { status: 'resolved', assignee: ravi._id, resolvedAt: ago(1) }),  // missed
  ].map((d) => ({ ...d, comments: [], __v: 0 })));

  console.log('Seeded. Log in with any of these (password Password@123):');
  console.log('  lead@triagedesk.test  (lead)\n  asha@triagedesk.test  (member)\n  ravi@triagedesk.test  (member)');
  await mongoose.disconnect();
})();
