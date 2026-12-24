const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const env = require('../config/env');
const { failure } = require('../utils/response');

// IP asli dikirim gateway lewat x-client-ip (dipercaya karena gateway secret sudah diverifikasi).
const clientKey = (req) => ipKeyGenerator(req.get('x-client-ip') || req.ip || '0.0.0.0');

const limiter = (limit, extra = {}) =>
  rateLimit({
    windowMs: env.rate.windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: clientKey,
    handler: (req, res) =>
      failure(res, { status: 429, code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan, coba lagi nanti' }),
    ...extra,
  });

module.exports = { limiter };
