const env = require('../config/env');
const { success } = require('../utils/response');
const authService = require('../services/auth.service');
const tokenService = require('../services/token.service');

const COOKIE = 'refresh_token';
const cookieOptions = () => ({ httpOnly: true, sameSite: 'strict', secure: env.cookieSecure, path: '/api/auth' });

// Refresh token hanya dikirim lewat cookie httpOnly agar tidak bisa dibaca JavaScript.
function sendSession(res, message, user, tokens) {
  const { refreshToken, ...access } = tokens;
  res.cookie(COOKIE, refreshToken, { ...cookieOptions(), maxAge: env.refreshTtlDays * 86400000 });
  return success(res, { message, data: { user, ...access } });
}

module.exports = {
  async register(req, res) {
    const user = await authService.register(req.validated.body);
    success(res, { status: 201, message: 'Registrasi berhasil', data: user });
  },
  async login(req, res) {
    const { user, tokens } = await authService.login(req.validated.body);
    sendSession(res, 'Login berhasil', user, tokens);
  },
  async refresh(req, res) {
    const { user, tokens } = await tokenService.rotate(req.cookies[COOKIE]);
    sendSession(res, 'Token diperbarui', user, tokens);
  },
  async logout(req, res) {
    if (req.cookies[COOKIE]) await tokenService.revoke(req.cookies[COOKIE]);
    res.clearCookie(COOKIE, cookieOptions());
    success(res, { message: 'Logout berhasil' });
  },
  async logoutAll(req, res) {
    await tokenService.revokeAll(req.user.id);
    res.clearCookie(COOKIE, cookieOptions());
    success(res, { message: 'Semua sesi telah diakhiri' });
  },
  me(req, res) {
    success(res, { data: req.user });
  },
};
