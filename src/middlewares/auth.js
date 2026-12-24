const AppError = require('../utils/AppError');
const tokenService = require('../services/token.service');

const unauthorized = (code, message) => new AppError(401, code, message);

async function resolveUser(req) {
  const [scheme, token] = (req.get('authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw unauthorized('UNAUTHENTICATED', 'Silakan masuk terlebih dahulu');
  return tokenService.authenticate(token);
}

async function authenticate(req, res, next) {
  req.user = await resolveUser(req);
  next();
}

// Untuk endpoint publik yang memberi informasi tambahan bila pengguna sudah masuk.
async function optionalAuth(req, res, next) {
  if (req.get('authorization')) req.user = await resolveUser(req);
  next();
}

const authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki hak akses untuk tindakan ini'));

module.exports = { authenticate, optionalAuth, authorize };
