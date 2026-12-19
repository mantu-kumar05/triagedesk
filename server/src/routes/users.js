const express = require('express');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { asyncHandler } = require('../utils/apiError');

const router = express.Router();

// Used by the UI to fill the "assign to" list.
router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const users = await User.find().sort({ name: 1 }).select('name role');
  res.json({ users });
}));

module.exports = router;
