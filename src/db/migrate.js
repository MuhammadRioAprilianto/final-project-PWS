const fs = require('fs');
const path = require('path');
const { pool, withTransaction } = require('./pool');

const directory = path.join(__dirname, 'migrations');

async function migrate({ log = console.log } = {}) {
  const files = fs.readdirSync(directory).filter((file) => file.endsWith('.sql')).sort();
  await withTransaction(async (client) => {
    // Mencegah dua proses menjalankan migrasi bersamaan.
    await client.query('SELECT pg_advisory_xact_lock(727274)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())'
    );
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((row) => row.name));
    for (const file of files.filter((name) => !applied.has(name))) {
      await client.query(fs.readFileSync(path.join(directory, file), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      log(`Migrasi diterapkan: ${file}`);
    }
  });
  log('Skema database sudah mutakhir.');
}

if (require.main === module) {
  migrate()
    .then(() => pool.end())
    .catch((error) => {
      console.error('Migrasi gagal:', error.message);
      process.exit(1);
    });
}

module.exports = { migrate };
