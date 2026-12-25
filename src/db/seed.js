const bcrypt = require('bcrypt');
const env = require('../config/env');
const { pool } = require('./pool');

const CATEGORIES = ['Seminar', 'Workshop', 'Pelatihan', 'Kompetisi', 'Sosial', 'Olahraga'];

const SAMPLE_EVENTS = [
  ['Seminar Keamanan Web', 7, 'Aula Utama, Jakarta', 100, 'Seminar', 'Pengenalan SQL injection, XSS, dan cara pencegahannya.'],
  ['Workshop REST API dengan Express', 14, 'Laboratorium Komputer 2, Bandung', 30, 'Workshop', 'Praktik membangun REST API menggunakan Express dan PostgreSQL.'],
  ['Pelatihan Kepemimpinan Organisasi', 30, 'Gedung Serbaguna, Yogyakarta', 50, 'Pelatihan', 'Pelatihan dasar kepemimpinan untuk anggota organisasi.'],
  ['Bakti Sosial Akhir Pekan', 45, 'Desa Sukamaju, Bogor', 40, 'Sosial', 'Kegiatan berbagi dan kerja bakti bersama warga.'],
];

async function seed() {
  const { name, email, password } = env.admin;
  if (password.length < 8) throw new Error('ADMIN_PASSWORD minimal 8 karakter');
  if (env.nodeEnv === 'production' && password === 'Admin12345!') {
    throw new Error('Ganti ADMIN_PASSWORD bawaan sebelum seeding di production');
  }

  for (const category of CATEGORIES) {
    await pool.query('INSERT INTO categories (name) VALUES ($1) ON CONFLICT DO NOTHING', [category]);
  }

  const hash = await bcrypt.hash(password, env.bcryptRounds);
  const inserted = await pool.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'admin')
     ON CONFLICT DO NOTHING RETURNING id`,
    [name, email, hash]
  );
  console.log(inserted.rowCount ? `Akun admin dibuat: ${email}` : `Akun ${email} sudah ada, tidak diubah.`);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM events');
  if (rows[0].total === 0 && env.nodeEnv !== 'production') {
    for (const [title, days, location, quota, category, description] of SAMPLE_EVENTS) {
      await pool.query(
        `INSERT INTO events (name, event_date, location, quota, category_id, description)
         SELECT $1, now() + make_interval(days => $2), $3, $4, id, $6 FROM categories WHERE name = $5`,
        [title, days, location, quota, category, description]
      );
    }
    console.log('Contoh event ditambahkan.');
  }
}

seed()
  .then(() => pool.end())
  .catch((error) => {
    console.error('Seed gagal:', error.message);
    process.exit(1);
  });
