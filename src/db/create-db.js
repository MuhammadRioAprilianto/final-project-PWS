const { Client } = require('pg');
const env = require('../config/env');

async function createDatabase(name = env.db.database) {
  const { host, port, user, password, ssl } = env.db;
  const client = new Client({ host, port, user, password, database: 'postgres', ssl: ssl ? {} : false });
  try {
    await client.connect();
  } catch (error) {
    // Database cloud sering tidak memberi akses ke database "postgres".
    throw new Error(`Gagal terhubung ke PostgreSQL di ${host}:${port}: ${error.message}. Periksa DB_* pada .env.`);
  }
  try {
    const found = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (found.rowCount === 0) {
      // Nama database tidak bisa diparameterkan, sehingga di-escape sebagai identifier.
      await client.query(`CREATE DATABASE ${client.escapeIdentifier(name)}`);
      console.log(`Database "${name}" dibuat.`);
    } else {
      console.log(`Database "${name}" sudah ada.`);
    }
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  createDatabase().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { createDatabase };
