require('dotenv').config();

// Local development/test fallback only; production must configure JWT_SECRET.
const jwtSecret = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production' ? null : 'dev-only-secret-change-me'
);
if (!jwtSecret) throw new Error('JWT_SECRET is required in production');

module.exports = {
  port: process.env.PORT || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/triagedesk',
  jwtSecret,
  jwtExpiresIn: '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};
