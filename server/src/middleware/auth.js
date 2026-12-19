const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/apiError');

const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Authentication required');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new ApiError(401, 'Invalid or expired token');
  }
  const user = await User.findById(payload.sub).select('-passwordHash');
  if (!user) throw new ApiError(401, 'User no longer exists');
  req.user = user;
  next();
});

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) return next(new ApiError(403, 'Only a lead can do this'));
  next();
};

module.exports = { requireAuth, requireRole };
