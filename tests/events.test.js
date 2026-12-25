const { api, pool, resetDatabase, createUser, eventPayload, participant, futureDate } = require('./helpers');

let admin;
let user;
let other;
let categoryId;
let eventId;
let registrationId;

beforeAll(async () => {
  await resetDatabase();
  admin = (await createUser('admin@example.com', 'admin')).token;
  user = (await createUser('budi@example.com')).token;
  other = (await createUser('ani@example.com')).token;
  categoryId = (await api('post', '/api/categories', admin).send({ name: 'Seminar' })).body.data.id;
});
afterAll(() => pool.end());

describe('CRUD event (admin)', () => {
  test('peserta tidak boleh membuat event (403), tamu 401', async () => {
    expect((await api('post', '/api/events', user).send(eventPayload(categoryId))).status).toBe(403);
    expect((await api('post', '/api/events').send(eventPayload(categoryId))).status).toBe(401);
  });

  test('admin membuat event', async () => {
    const res = await api('post', '/api/events', admin).send(eventPayload(categoryId));
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ category: 'Seminar', registeredCount: 0, remainingQuota: 2 });
    eventId = res.body.data.id;
  });

  test.each([
    ['kuota nol', { quota: 0 }],
    ['tanggal lampau', { eventDate: futureDate(-1) }],
    ['tag HTML', { description: '<img src=x onerror=alert(1)> teks panjang' }],
    ['field tidak dikenal', { createdBy: 99 }],
    ['kategori tidak ada', { categoryId: 9999 }],
  ])('menolak %s dengan 400', async (label, override) => {
    const res = await api('post', '/api/events', admin).send(eventPayload(categoryId, override));
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('daftar, detail, dan pembaruan event', async () => {
    const list = await api('get', '/api/events?q=seminar&upcoming=true');
    expect(list.status).toBe(200);
    expect(list.body.meta.total).toBe(1);
    expect((await api('get', `/api/events/${eventId}`)).status).toBe(200);
    const updated = await api('put', `/api/events/${eventId}`, admin).send(eventPayload(categoryId, { name: 'Seminar Baru' }));
    expect(updated.body.data.name).toBe('Seminar Baru');
  });

  test('event yang sudah lewat bisa diperbaiki selama tanggalnya tetap', async () => {
    const past = '2020-01-01T02:00:00.000Z';
    await pool.query('UPDATE events SET event_date = $2 WHERE id = $1', [eventId, past]);
    const same = await api('put', `/api/events/${eventId}`, admin).send(eventPayload(categoryId, { eventDate: past }));
    expect(same.status).toBe(200);
    const moved = await api('put', `/api/events/${eventId}`, admin).send(eventPayload(categoryId, { eventDate: futureDate(-3) }));
    expect(moved.status).toBe(400);
    await api('put', `/api/events/${eventId}`, admin).send(eventPayload(categoryId));
  });

  test('parameter pencarian berisi SQL diperlakukan sebagai teks', async () => {
    const res = await api('get', `/api/events?q=${encodeURIComponent("'; DROP TABLE events; --")}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
    expect((await api('get', '/api/events?q=%25')).body.data).toHaveLength(0);
    expect((await api('get', `/api/events/${eventId}`)).status).toBe(200);
  });

  test('ID tidak valid 400, tidak ditemukan 404', async () => {
    expect((await api('get', '/api/events/abc')).status).toBe(400);
    expect((await api('get', '/api/events/99999')).status).toBe(404);
  });

  test('kategori yang masih dipakai tidak bisa dihapus', async () => {
    expect((await api('delete', `/api/categories/${categoryId}`, admin)).status).toBe(409);
  });
});

describe('CRUD pendaftaran (peserta)', () => {
  const url = () => `/api/events/${eventId}/registrations`;

  test('admin tidak bisa mendaftar', async () => {
    expect((await api('post', url(), admin).send(participant)).status).toBe(403);
  });

  test('nomor telepon tidak valid ditolak', async () => {
    const res = await api('post', url(), user).send({ ...participant, participantPhone: 'abc' });
    expect(res.status).toBe(400);
  });

  test('peserta mendaftar, pendaftaran ganda ditolak', async () => {
    const res = await api('post', url(), user).send(participant);
    expect(res.status).toBe(201);
    registrationId = res.body.data.id;
    expect((await api('post', url(), user).send(participant)).body.error.code).toBe('ALREADY_REGISTERED');
  });

  test('melihat dan mengubah pendaftaran sendiri', async () => {
    expect((await api('get', '/api/registrations/me', user)).body.data).toHaveLength(1);
    const res = await api('put', `/api/registrations/${registrationId}`, user).send({ ...participant, participantName: 'Budi S' });
    expect(res.status).toBe(200);
    expect(res.body.data.participantName).toBe('Budi S');
  });

  test('pengguna lain tidak dapat melihat, mengubah, atau menghapus (IDOR)', async () => {
    const path = `/api/registrations/${registrationId}`;
    expect((await api('get', path, other)).status).toBe(404);
    expect((await api('put', path, other).send(participant)).status).toBe(404);
    expect((await api('delete', path, other)).status).toBe(404);
  });

  test('kuota tidak terlampaui walau request bersamaan', async () => {
    const tokens = [other, (await createUser('c@example.com')).token, (await createUser('d@example.com')).token];
    const results = await Promise.all(tokens.map((token) => api('post', url(), token).send(participant)));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect((await api('get', `/api/events/${eventId}`)).body.data.remainingQuota).toBe(0);
  });

  test('kuota tidak boleh diturunkan di bawah jumlah pendaftar', async () => {
    const res = await api('put', `/api/events/${eventId}`, admin).send(eventPayload(categoryId, { quota: 1 }));
    expect(res.status).toBe(409);
  });

  test('admin melihat daftar peserta, peserta tidak boleh', async () => {
    expect((await api('get', url(), admin)).body.data).toHaveLength(2);
    expect((await api('get', url(), user)).status).toBe(403);
  });

  test('membatalkan pendaftaran', async () => {
    expect((await api('delete', `/api/registrations/${registrationId}`, user)).status).toBe(200);
    expect((await api('get', `/api/registrations/${registrationId}`, user)).status).toBe(404);
  });

  test('menghapus event ikut menghapus pendaftarannya', async () => {
    expect((await api('delete', `/api/events/${eventId}`, admin)).status).toBe(200);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS total FROM registrations');
    expect(rows[0].total).toBe(0);
  });
});
