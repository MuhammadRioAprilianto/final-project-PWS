const { pool } = require('../db/pool');

const SELECT = `
  SELECT r.id, r.event_id AS "eventId", r.user_id AS "userId",
         r.participant_name AS "participantName", r.participant_address AS "participantAddress",
         r.participant_phone AS "participantPhone", r.created_at AS "createdAt", r.updated_at AS "updatedAt",
         e.name AS "eventName", e.event_date AS "eventDate", e.location AS "eventLocation"
    FROM registrations r JOIN events e ON e.id = r.event_id`;

module.exports = {
  async countByEvent(eventId, db = pool) {
    const { rows } = await db.query('SELECT COUNT(*)::int AS total FROM registrations WHERE event_id = $1', [eventId]);
    return rows[0].total;
  },
  async existsForUser(eventId, userId, db = pool) {
    const { rowCount } = await db.query('SELECT 1 FROM registrations WHERE event_id = $1 AND user_id = $2', [eventId, userId]);
    return rowCount > 0;
  },
  async create(eventId, userId, data, db) {
    const { rows } = await db.query(
      `INSERT INTO registrations (event_id, user_id, participant_name, participant_address, participant_phone)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [eventId, userId, data.participantName, data.participantAddress, data.participantPhone]
    );
    return rows[0].id;
  },
  async findById(id) {
    const { rows } = await pool.query(`${SELECT} WHERE r.id = $1`, [id]);
    return rows[0] || null;
  },
  async findByUser(userId) {
    const { rows } = await pool.query(`${SELECT} WHERE r.user_id = $1 ORDER BY e.event_date`, [userId]);
    return rows;
  },
  async findByEvent(eventId) {
    const { rows } = await pool.query(`${SELECT} WHERE r.event_id = $1 ORDER BY r.created_at`, [eventId]);
    return rows;
  },
  async update(id, data) {
    await pool.query(
      `UPDATE registrations SET participant_name = $2, participant_address = $3, participant_phone = $4,
              updated_at = now() WHERE id = $1`,
      [id, data.participantName, data.participantAddress, data.participantPhone]
    );
  },
  async remove(id) {
    await pool.query('DELETE FROM registrations WHERE id = $1', [id]);
  },
};
