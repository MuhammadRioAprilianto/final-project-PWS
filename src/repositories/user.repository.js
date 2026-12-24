const { pool } = require('../db/pool');

const PUBLIC = 'id, name, email, role, created_at AS "createdAt"';

module.exports = {
  async create({ name, email, passwordHash }) {
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING ${PUBLIC}`,
      [name, email, passwordHash]
    );
    return rows[0];
  },
  async findByEmail(email) {
    const { rows } = await pool.query(
      `SELECT ${PUBLIC}, password_hash AS "passwordHash" FROM users WHERE lower(email) = lower($1)`,
      [email]
    );
    return rows[0] || null;
  },
  async findById(id, db = pool) {
    const { rows } = await db.query(`SELECT ${PUBLIC} FROM users WHERE id = $1`, [id]);
    return rows[0] || null;
  },
};
