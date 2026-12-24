const bcrypt = require('bcrypt');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const userRepository = require('../repositories/user.repository');
const tokenService = require('./token.service');

// Dipakai saat email tidak ditemukan agar waktu respons login tetap serupa.
const dummyHash = bcrypt.hashSync('dummy-password-for-timing', env.bcryptRounds);

const emailTaken = () => new AppError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar');

async function register({ name, email, password }) {
  if (await userRepository.findByEmail(email)) throw emailTaken();
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  try {
    // Role tidak pernah diambil dari input: registrasi selalu menghasilkan peserta.
    return await userRepository.create({ name, email, passwordHash });
  } catch (error) {
    if (error.code === '23505') throw emailTaken();
    throw error;
  }
}

async function login({ email, password }) {
  const found = await userRepository.findByEmail(email);
  const matches = await bcrypt.compare(password, found ? found.passwordHash : dummyHash);
  if (!found || !matches) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  const { passwordHash, ...user } = found;
  return { user, tokens: await tokenService.issue(user) };
}

module.exports = { register, login };
