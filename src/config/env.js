const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const text = (name, fallback = '') => process.env[name] || fallback;
const number = (name, fallback) => {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value)) throw new Error(`Environment ${name} harus berupa angka`);
  return value;
};

function secret(name) {
  const value = text(name);
  if (value.length < 32 || value === '__GENERATE__') {
    throw new Error(`Environment ${name} wajib diisi minimal 32 karakter. Jalankan "npm run env:init".`);
  }
  return value;
}

const env = {
  nodeEnv: text('NODE_ENV', 'development'),
  timezone: text('APP_TIMEZONE', 'Asia/Jakarta'),
  db: {
    host: text('DB_HOST', 'localhost'),
    port: number('DB_PORT', 5432),
    user: text('DB_USER', 'postgres'),
    password: text('DB_PASSWORD'),
    database: text('NODE_ENV') === 'test' ? text('DB_NAME_TEST', 'eventman_test') : text('DB_NAME', 'eventman'),
    ssl: text('DB_SSL') === 'true',
  },
  api: { host: text('API_HOST', '127.0.0.1'), port: number('API_PORT', 4000) },
  gateway: {
    host: text('GATEWAY_HOST', '0.0.0.0'),
    port: number('GATEWAY_PORT', 3000),
    apiUrl: text('API_URL', 'http://127.0.0.1:4000'),
  },
  trustProxy: number('TRUST_PROXY', 0),
  jwtSecret: secret('JWT_ACCESS_SECRET'),
  gatewaySecret: secret('GATEWAY_SECRET'),
  accessTtlSeconds: number('ACCESS_TOKEN_TTL_SECONDS', 900),
  refreshTtlDays: number('REFRESH_TOKEN_TTL_DAYS', 7),
  cookieSecure: text('COOKIE_SECURE') === 'true',
  bcryptRounds: number('BCRYPT_ROUNDS', 12),
  rate: {
    windowMs: number('RATE_WINDOW_MS', 900000),
    global: number('RATE_MAX_GLOBAL', 600),
    auth: number('RATE_MAX_AUTH', 20),
    ai: number('RATE_MAX_AI', 60),
  },
  admin: {
    name: text('ADMIN_NAME', 'Administrator'),
    email: text('ADMIN_EMAIL', 'admin@eventman.local').toLowerCase(),
    password: text('ADMIN_PASSWORD'),
  },
  ai: {
    apiKey: text('GEMINI_API_KEY').trim(),
    model: text('GEMINI_MODEL', 'gemini-3.8-flash'),
    baseUrl: text('GEMINI_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta'),
    timeoutMs: number('GEMINI_TIMEOUT_MS', 12000),
    dailyLimit: number('GEMINI_DAILY_LIMIT', 500),
  },
};

module.exports = env;
