const env = require('./config/env');
const { pool } = require('./db/pool');
const { createApp } = require('./app');

const server = createApp().listen(env.api.port, env.api.host, (error) => {
  if (error) throw error;
  console.log(`[api] berjalan di http://${env.api.host}:${env.api.port}`);
});

pool.query('SELECT 1')
  .then(() => console.log('[api] database terhubung'))
  .catch((error) => console.error('[api] database belum dapat dihubungi:', error.message));

// Shutdown rapi agar process manager bisa melakukan restart tanpa memutus transaksi.
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => pool.end().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  });
}
