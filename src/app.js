const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { pool } = require('./db/pool');
const { success, failure } = require('./utils/response');
const { requireGateway, requestId, requireJson } = require('./middlewares/security');
const { limiter } = require('./middlewares/rateLimit');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const routes = require('./routes');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(requestId);
  app.use(helmet());
  app.use((req, res, next) => {
    res.set('cache-control', 'no-store');
    next();
  });

  app.get('/health', (req, res) => success(res, { data: { service: 'api', status: 'up' } }));
  app.get('/health/db', async (req, res) => {
    try {
      await pool.query('SELECT 1');
      success(res, { data: { database: 'up' } });
    } catch {
      failure(res, { status: 503, code: 'DATABASE_DOWN', message: 'Database tidak dapat dihubungi' });
    }
  });

  app.use(requireGateway);
  app.use(limiter(env.rate.global));
  app.use(requireJson);
  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());
  app.use('/api', routes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
