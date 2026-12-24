const { pool } = require('../db/pool');

module.exports = {
  async insert({ userId, familyId, tokenHash, ttlDays }, db = pool) {
    await db.query(
      `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
       VALUES ($1, $2, $3, now() + make_interval(days => $4))`,
      [userId, familyId, tokenHash, ttlDays]
    );
  },
  async findOwnerId(tokenHash, db) {
    const { rows } = await db.query('SELECT user_id AS "userId" FROM refresh_tokens WHERE token_hash = $1', [tokenHash]);
    return rows[0]?.userId ?? null;
  },
  // Mengurutkan refresh dan logout milik pengguna yang sama agar tidak saling mendahului.
  async lockUser(userId, db) {
    await db.query('SELECT id FROM users WHERE id = $1 FOR NO KEY UPDATE', [userId]);
  },
  async findByHashForUpdate(tokenHash, db) {
    const { rows } = await db.query(
      `SELECT id, user_id AS "userId", family_id AS "familyId", revoked_at AS "revokedAt",
              expires_at <= now() AS expired
         FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash]
    );
    return rows[0] || null;
  },
  async revokeById(id, db = pool) {
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id]);
  },
  async revokeFamily(familyId, db = pool) {
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId]);
  },
  async revokeFamilyByHash(tokenHash, db) {
    await db.query(
      `UPDATE refresh_tokens SET revoked_at = now()
        WHERE revoked_at IS NULL AND family_id IN (SELECT family_id FROM refresh_tokens WHERE token_hash = $1)`,
      [tokenHash]
    );
  },
  async revokeAllForUser(userId, db) {
    await db.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  },
  // Mengembalikan pemilik sesi hanya jika sesi belum dicabut dan belum kedaluwarsa.
  async findSessionUser(userId, familyId) {
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.role
         FROM users u
        WHERE u.id = $1 AND EXISTS (
          SELECT 1 FROM refresh_tokens t
           WHERE t.user_id = u.id AND t.family_id = $2 AND t.revoked_at IS NULL AND t.expires_at > now())`,
      [userId, familyId]
    );
    return rows[0] || null;
  },
};
