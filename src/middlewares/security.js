const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');

const digest = (value) => crypto.createHash('sha256').update(value).digest();

// API hanya menerima request yang diteruskan gateway / Vercel Middleware.
function requireGateway(req, res, next) {
  const provided = digest(req.get('x-gateway-secret') || '');
  if (!crypto.timingSafeEqual(provided, digest(env.gatewaySecret))) {
    return next(new AppError(403, 'GATEWAY_REQUIRED', 'Akses harus melalui gateway'));
  }
  return next();
}

function requestId(req, res, next) {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[A-Za-z0-9-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  res.set('x-request-id', req.id);
  next();
}

// Body hanya boleh JSON. Ini juga menutup celah CSRF lewat form HTML biasa.
function requireJson(req, res, next) {
  const hasBody = Number(req.get('content-length') || 0) > 0 || req.get('transfer-encoding');
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && hasBody && !req.is('application/json')) {
    return next(new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type harus application/json'));
  }
  return next();
}

module.exports = { requireGateway, requestId, requireJson };
