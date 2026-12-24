const { pool } = require('../db/pool');

const SELECT = `
  SELECT e.id, e.name, e.event_date AS "eventDate", e.location, e.quota,
         e.category_id AS "categoryId", c.name AS category, e.description,
         COALESCE(r.total, 0) AS "registeredCount",
         GREATEST(e.quota - COALESCE(r.total, 0), 0) AS "remainingQuota"
    FROM events e
    JOIN categories c ON c.id = e.category_id
    LEFT JOIN (SELECT event_id, COUNT(*)::int AS total FROM registrations GROUP BY event_id) r ON r.event_id = e.id`;

// Karakter wildcard dari pengguna diperlakukan sebagai teks biasa.
const like = (value) => `%${value.replace(/[\\%_]/g, '\\$&')}%`;

function buildFilter({ q, location, categoryId, upcoming, from, to }) {
  const where = [];
  const values = [];
  const add = (clause, value) => {
    values.push(value);
    where.push(clause.replaceAll('?', `$${values.length}`));
  };
  if (q) add('(e.name ILIKE ? OR e.description ILIKE ?)', like(q));
  if (location) add('e.location ILIKE ?', like(location));
  if (categoryId) add('e.category_id = ?', categoryId);
  if (from) add('e.event_date >= ?', from);
  if (to) add('e.event_date < ?', to);
  if (upcoming) where.push('e.event_date > now()');
  return { sql: where.length ? ` WHERE ${where.join(' AND ')}` : '', values };
}

module.exports = {
  async findMany(filter, { limit, offset }) {
    const { sql, values } = buildFilter(filter);
    const next = values.length + 1;
    const [list, count] = await Promise.all([
      pool.query(`${SELECT}${sql} ORDER BY e.event_date ASC, e.id LIMIT $${next} OFFSET $${next + 1}`, [...values, limit, offset]),
      pool.query(`SELECT COUNT(*)::int AS total FROM events e${sql}`, values),
    ]);
    return { rows: list.rows, total: count.rows[0].total };
  },
  async findById(id) {
    const { rows } = await pool.query(`${SELECT} WHERE e.id = $1`, [id]);
    return rows[0] || null;
  },
  // Mengunci baris event agar pengecekan kuota aman saat banyak request bersamaan.
  async lockById(id, db) {
    const { rows } = await db.query(
      'SELECT id, quota, event_date AS "eventDate", event_date <= now() AS "isPast" FROM events WHERE id = $1 FOR UPDATE',
      [id]
    );
    return rows[0] || null;
  },
  async create(data, userId) {
    const { rows } = await pool.query(
      `INSERT INTO events (name, event_date, location, quota, category_id, description, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [data.name, data.eventDate, data.location, data.quota, data.categoryId, data.description, userId]
    );
    return rows[0].id;
  },
  async update(id, data, db) {
    await db.query(
      `UPDATE events SET name = $2, event_date = $3, location = $4, quota = $5,
              category_id = $6, description = $7, updated_at = now() WHERE id = $1`,
      [id, data.name, data.eventDate, data.location, data.quota, data.categoryId, data.description]
    );
  },
  async remove(id) {
    const { rowCount } = await pool.query('DELETE FROM events WHERE id = $1', [id]);
    return rowCount > 0;
  },
};
