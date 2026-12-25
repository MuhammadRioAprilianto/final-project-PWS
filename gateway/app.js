const http = require('http');
const https = require('https');
const path = require('path');
const express = require('express');
const { ipKeyGenerator } = require('express-rate-limit');
const helmet = require('helmet');
const env = require('../src/config/env');
const AppError = require('../src/utils/AppError');
const { success } = require('../src/utils/response');
const { requestId, requireJson } = require('../src/middlewares/security');
const { limiter } = require('../src/middlewares/rateLimit');
const { notFound, errorHandler } = require('../src/middlewares/errorHandler');

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'];
const ROUTES = /^\/api\/(auth|events|registrations|categories|ai)(\/|$)/;
const MAX_BODY = 10 * 1024;
const FORWARDED = ['accept', 'authorization', 'content-type', 'content-length', 'cookie', 'user-agent'];

// Validasi awal sebelum request diteruskan ke API.
function validateRequest(req, res, next) {
  if (!METHODS.includes(req.method)) return next(new AppError(405, 'METHOD_NOT_ALLOWED', 'HTTP method tidak diizinkan'));
  // Dinormalisasi dulu agar "../" tidak bisa dipakai keluar dari daftar rute.
  const url = new URL(req.originalUrl, 'http://gateway.local');
  req.upstreamPath = url.pathname + url.search;
  if (!ROUTES.test(url.pathname)) return next(new AppError(404, 'NOT_FOUND', 'Endpoint tidak ditemukan'));
  if (req.originalUrl.length > 2048) return next(new AppError(414, 'URI_TOO_LONG', 'URL terlalu panjang'));
  if (Number(req.get('content-length') || 0) > MAX_BODY || req.get('transfer-encoding')) {
    return next(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Ukuran request terlalu besar'));
  }
  return next();
}

function proxy(apiUrl) {
  const target = new URL(apiUrl);
  const transport = target.protocol === 'https:' ? https : http;
  return (req, res, next) => {
    // Hanya header yang dikenal yang diteruskan; x-gateway-secret dari client tidak pernah ikut.
    const headers = Object.fromEntries(FORWARDED.filter((h) => req.headers[h]).map((h) => [h, req.headers[h]]));
    Object.assign(headers, { 'x-gateway-secret': env.gatewaySecret, 'x-client-ip': req.ip, 'x-request-id': req.id });

    const upstream = transport.request(
      new URL(req.upstreamPath, target),
      { method: req.method, headers, timeout: 15000 },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      }
    );
    upstream.on('timeout', () => upstream.destroy(new Error('timeout')));
    upstream.on('error', (error) => {
      if (res.headersSent) return res.destroy();
      return next(
        error.message === 'timeout'
          ? new AppError(504, 'UPSTREAM_TIMEOUT', 'Layanan terlalu lama merespons')
          : new AppError(502, 'UPSTREAM_UNAVAILABLE', 'Layanan sedang tidak tersedia')
      );
    });
    req.pipe(upstream);
  };
}

function createGateway({ apiUrl = env.gateway.apiUrl } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.trustProxy);
  app.use(requestId);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'"],
        'script-src': ["'self'"],
        'style-src': ["'self'"],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        // Jangan paksa HTTPS saat dijalankan lokal tanpa sertifikat.
        'upgrade-insecure-requests': env.cookieSecure ? [] : null,
      },
    },
    hsts: env.cookieSecure,
  }));

  app.get('/health', (req, res) => success(res, { data: { service: 'gateway', status: 'up' } }));
  app.use('/api', limiter(env.rate.global, { keyGenerator: (req) => ipKeyGenerator(req.ip || '0.0.0.0') }), validateRequest, requireJson, proxy(apiUrl));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createGateway };
