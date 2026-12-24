const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../db/pool');
const tokenRepository = require('../repositories/token.repository');
const userRepository = require('../repositories/user.repository');

const OPTIONS = { issuer: 'eventman', audience: 'eventman-web' };

// Refresh token disimpan sebagai hash sehingga kebocoran database tidak membocorkan token.
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const signAccessToken = (user, familyId) =>
  jwt.sign({ role: user.role, sid: familyId }, env.jwtSecret, {
    ...OPTIONS,
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: env.accessTtlSeconds,
  });

async function issue(user, familyId = crypto.randomUUID(), db) {
  const refreshToken = crypto.randomBytes(48).toString('base64url');
  await tokenRepository.insert(
    { userId: user.id, familyId, tokenHash: hashToken(refreshToken), ttlDays: env.refreshTtlDays },
    db
  );
  return { accessToken: signAccessToken(user, familyId), expiresIn: env.accessTtlSeconds, refreshToken };
}

async function authenticate(accessToken) {
  let payload;
  try {
    payload = jwt.verify(accessToken, env.jwtSecret, { ...OPTIONS, algorithms: ['HS256'] });
  } catch (error) {
    throw error.name === 'TokenExpiredError'
      ? new AppError(401, 'TOKEN_EXPIRED', 'Access token kedaluwarsa')
      : new AppError(401, 'INVALID_TOKEN', 'Access token tidak valid');
  }
  // Pemeriksaan sesi membuat logout langsung membatalkan access token.
  const user = await tokenRepository.findSessionUser(Number(payload.sub), payload.sid);
  if (!user) throw new AppError(401, 'SESSION_REVOKED', 'Sesi sudah berakhir, silakan masuk kembali');
  return user;
}

const invalidRefresh = () => new AppError(401, 'INVALID_REFRESH_TOKEN', 'Sesi tidak valid, silakan masuk kembali');

async function rotate(refreshToken) {
  if (!refreshToken) throw invalidRefresh();
  // Error dilempar di luar transaksi agar pencabutan sesi tetap tersimpan (COMMIT).
  const result = await withTransaction(async (db) => {
    const tokenHash = hashToken(refreshToken);
    const ownerId = await tokenRepository.findOwnerId(tokenHash, db);
    if (!ownerId) return null;
    await tokenRepository.lockUser(ownerId, db);
    const stored = await tokenRepository.findByHashForUpdate(tokenHash, db);
    if (!stored) return null;
    if (stored.revokedAt) {
      // Token lama dipakai lagi: kemungkinan dicuri, cabut seluruh rangkaian sesi.
      await tokenRepository.revokeFamily(stored.familyId, db);
      return null;
    }
    if (stored.expired) return null;
    await tokenRepository.revokeById(stored.id, db);
    const user = await userRepository.findById(stored.userId, db);
    return { user, tokens: await issue(user, stored.familyId, db) };
  });
  if (!result) throw invalidRefresh();
  return result;
}

const revoke = (refreshToken) =>
  withTransaction(async (db) => {
    const tokenHash = hashToken(refreshToken);
    const ownerId = await tokenRepository.findOwnerId(tokenHash, db);
    if (!ownerId) return;
    await tokenRepository.lockUser(ownerId, db);
    await tokenRepository.revokeFamilyByHash(tokenHash, db);
  });

const revokeAll = (userId) =>
  withTransaction(async (db) => {
    await tokenRepository.lockUser(userId, db);
    await tokenRepository.revokeAllForUser(userId, db);
  });

module.exports = { issue, authenticate, rotate, revoke, revokeAll };
