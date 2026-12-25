const jwt = require('jsonwebtoken');
const { api, pool, env, PASSWORD, resetDatabase, createUser } = require('./helpers');

beforeAll(resetDatabase);
afterAll(() => pool.end());

const account = { name: 'Siti Aminah', email: 'siti@example.com', password: PASSWORD };
const cookieOf = (res) => res.headers['set-cookie'][0].split(';')[0];
const login = () => api('post', '/api/auth/login').send({ email: account.email, password: PASSWORD });

describe('Register dan login', () => {
  test('register membuat peserta dan password disimpan sebagai hash bcrypt', async () => {
    const res = await api('post', '/api/auth/register').send(account);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ success: true, data: { role: 'peserta' } });
    expect(res.body.data.passwordHash).toBeUndefined();
    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [account.email]);
    expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test('email ganda ditolak 409', async () => {
    const res = await api('post', '/api/auth/register').send({ ...account, email: 'SITI@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('role tidak bisa disisipkan saat register', async () => {
    const res = await api('post', '/api/auth/register').send({ ...account, email: 'x@example.com', role: 'admin' });
    expect(res.status).toBe(400);
  });

  test('input berisi tag HTML ditolak', async () => {
    const res = await api('post', '/api/auth/register').send({ ...account, email: 'y@example.com', name: '<script>alert(1)</script>' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('login berhasil memberi access token dan cookie httpOnly', async () => {
    const res = await login();
    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toBeUndefined();
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
    expect(res.headers['set-cookie'][0]).toMatch(/SameSite=Strict/);
  });

  test('password salah dan email tidak dikenal dijawab sama', async () => {
    const wrong = await api('post', '/api/auth/login').send({ email: account.email, password: 'salah12345' });
    const unknown = await api('post', '/api/auth/login').send({ email: 'tidakada@example.com', password: 'salah12345' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  test('percobaan SQL injection pada login ditolak', async () => {
    const res = await api('post', '/api/auth/login').send({ email: "' OR 1=1 --", password: "' OR 1=1 --" });
    expect(res.status).toBe(400);
  });
});

describe('JWT, refresh token, dan pencabutan sesi', () => {
  test('endpoint terlindungi menolak tanpa token, token palsu, dan token kedaluwarsa', async () => {
    expect((await api('get', '/api/auth/me')).status).toBe(401);
    const forged = jwt.sign({ role: 'admin', sid: 'x' }, 'kunci-lain', { subject: '1' });
    expect((await api('get', '/api/auth/me', forged)).body.error.code).toBe('INVALID_TOKEN');
    const expired = jwt.sign({ role: 'peserta', sid: 'x', exp: Math.floor(Date.now() / 1000) - 10 }, env.jwtSecret, {
      subject: '1', issuer: 'eventman', audience: 'eventman-web',
    });
    expect((await api('get', '/api/auth/me', expired)).body.error.code).toBe('TOKEN_EXPIRED');
  });

  test('refresh memutar token; pemakaian ulang token lama mencabut sesi', async () => {
    const first = await login();
    const second = await api('post', '/api/auth/refresh').set('Cookie', cookieOf(first));
    expect(second.status).toBe(200);
    expect(cookieOf(second)).not.toBe(cookieOf(first));

    const reuse = await api('post', '/api/auth/refresh').set('Cookie', cookieOf(first));
    expect(reuse.status).toBe(401);
    expect((await api('post', '/api/auth/refresh').set('Cookie', cookieOf(second))).status).toBe(401);
    expect((await api('get', '/api/auth/me', second.body.data.accessToken)).status).toBe(401);
  });

  test('logout langsung membatalkan access token dan refresh token', async () => {
    const session = await login();
    const token = session.body.data.accessToken;
    expect((await api('get', '/api/auth/me', token)).status).toBe(200);
    await api('post', '/api/auth/logout').set('Cookie', cookieOf(session));
    expect((await api('get', '/api/auth/me', token)).body.error.code).toBe('SESSION_REVOKED');
    expect((await api('post', '/api/auth/refresh').set('Cookie', cookieOf(session))).status).toBe(401);
  });

  test('logout-all mengakhiri seluruh sesi', async () => {
    const a = await login();
    const b = await login();
    await api('post', '/api/auth/logout-all', a.body.data.accessToken);
    expect((await api('get', '/api/auth/me', b.body.data.accessToken)).status).toBe(401);
  });

  test('logout-all tetap berlaku saat refresh berjalan bersamaan', async () => {
    for (let i = 0; i < 8; i += 1) {
      const a = await login();
      const b = await login();
      const [refreshed] = await Promise.all([
        api('post', '/api/auth/refresh').set('Cookie', cookieOf(b)),
        api('post', '/api/auth/logout-all', a.body.data.accessToken),
      ]);
      // Refresh boleh menang lebih dulu, tetapi sesinya harus ikut tercabut.
      if (refreshed.status === 200) {
        expect((await api('get', '/api/auth/me', refreshed.body.data.accessToken)).status).toBe(401);
      }
    }
  });

  test('banyak refresh bersamaan tidak menghabiskan koneksi database', async () => {
    const sessions = [];
    for (let i = 0; i < 12; i += 1) sessions.push(await login());
    const results = await Promise.all(sessions.map((s) => api('post', '/api/auth/refresh').set('Cookie', cookieOf(s))));
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(200));
  });

  test('refresh token kedaluwarsa ditolak', async () => {
    const session = await createUser('exp@example.com');
    await pool.query("UPDATE refresh_tokens SET expires_at = now() - interval '1 minute'");
    expect((await api('post', '/api/auth/refresh').set('Cookie', session.cookie[0].split(';')[0])).status).toBe(401);
  });
});
