const request = require('supertest');
const bcrypt = require('bcrypt');
const env = require('../src/config/env');
const { pool } = require('../src/db/pool');
const { createApp } = require('../src/app');

const app = createApp();
const PASSWORD = 'Rahasia123';

// Request ke API dengan header yang biasanya ditambahkan gateway.
function api(method, url, token) {
  const call = request(app)[method](url).set('x-gateway-secret', env.gatewaySecret);
  return token ? call.set('authorization', `Bearer ${token}`) : call;
}

async function resetDatabase() {
  if (!env.db.database.includes('test')) throw new Error('DB_NAME_TEST harus mengandung kata "test"');
  await pool.query('TRUNCATE refresh_tokens, registrations, events, categories, users RESTART IDENTITY CASCADE');
}

async function createUser(email, role = 'peserta') {
  await pool.query('INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)', [
    'Pengguna Uji', email, await bcrypt.hash(PASSWORD, 4), role,
  ]);
  const response = await api('post', '/api/auth/login').send({ email, password: PASSWORD });
  return { token: response.body.data.accessToken, cookie: response.headers['set-cookie'] };
}

const futureDate = (days) => new Date(Date.now() + days * 86400000).toISOString();
const eventPayload = (categoryId, overrides = {}) => ({
  name: 'Seminar Uji', eventDate: futureDate(10), location: 'Aula Jakarta', quota: 2, categoryId,
  description: 'Deskripsi event untuk pengujian otomatis.', ...overrides,
});
const participant = { participantName: 'Budi Santoso', participantAddress: 'Jalan Merdeka 10, Jakarta', participantPhone: '081234567890' };

module.exports = { app, api, pool, request, env, PASSWORD, resetDatabase, createUser, eventPayload, participant, futureDate };
