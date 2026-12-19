const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const config = require('../config');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { ApiError, asyncHandler } = require('../utils/apiError');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name is too short').max(60),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});
const loginSchema = z.object({ email: z.string().trim().email(), password: z.string().min(1) });

const sign = (u) => jwt.sign({ sub: u._id.toString(), role: u.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
const publicUser = (u) => ({ id: u._id, name: u.name, email: u.email, role: u.role });

// The very first account becomes the team lead; everyone after is a member.
router.post('/register', asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);
  if (await User.findOne({ email: data.email.toLowerCase() })) {
    throw new ApiError(409, 'An account with this email already exists');
  }
  const isFirst = (await User.estimatedDocumentCount()) === 0;
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash: await bcrypt.hash(data.password, 10),
    role: isFirst ? 'lead' : 'member',
  });
  res.status(201).json({ token: sign(user), user: publicUser(user) });
}));

router.post('/login', asyncHandler(async (req, res) => {
  const data = loginSchema.parse(req.body);
  const user = await User.findOne({ email: data.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
    throw new ApiError(401, 'Incorrect email or password');
  }
  res.json({ token: sign(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
