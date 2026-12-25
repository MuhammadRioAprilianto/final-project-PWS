// Membuat database test (terpisah dari database aplikasi) dan menjalankan migrasi.
module.exports = async () => {
  require('./env');
  const { createDatabase } = require('../src/db/create-db');
  await createDatabase();
  const { migrate } = require('../src/db/migrate');
  const { pool } = require('../src/db/pool');
  await migrate({ log: () => {} });
  await pool.end();
};
