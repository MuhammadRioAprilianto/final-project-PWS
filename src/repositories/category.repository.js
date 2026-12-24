const { pool } = require('../db/pool');

module.exports = {
  async findAll() {
    const { rows } = await pool.query('SELECT id, name FROM categories ORDER BY name');
    return rows;
  },
  async findById(id) {
    const { rows } = await pool.query('SELECT id, name FROM categories WHERE id = $1', [id]);
    return rows[0] || null;
  },
  async create(name) {
    const { rows } = await pool.query('INSERT INTO categories (name) VALUES ($1) RETURNING id, name', [name]);
    return rows[0];
  },
  async update(id, name) {
    const { rows } = await pool.query('UPDATE categories SET name = $2 WHERE id = $1 RETURNING id, name', [id, name]);
    return rows[0] || null;
  },
  async remove(id) {
    const { rowCount } = await pool.query('DELETE FROM categories WHERE id = $1', [id]);
    return rowCount > 0;
  },
};
