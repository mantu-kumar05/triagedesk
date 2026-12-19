const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const errorHandler = require('./middleware/error');

function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '20kb' }));

  if (process.env.NODE_ENV !== 'test') {
    app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 }));
  }

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/users', require('./routes/users'));
  app.use('/api/issues', require('./routes/issues'));
  app.use('/api/stats', require('./routes/stats'));

  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
