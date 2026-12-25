const { app, api, pool, request } = require('./helpers');
const express = require('express');
const { createGateway } = require('../gateway/app');
const { limiter } = require('../src/middlewares/rateLimit');
const path = require('path');
const { execFileSync } = require('child_process');

let server;
let gateway;

beforeAll((done) => {
  server = app.listen(0, '127.0.0.1', () => {
    gateway = createGateway({ apiUrl: `http://127.0.0.1:${server.address().port}` });
    done();
  });
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

test('API menolak akses langsung tanpa gateway', async () => {
  const res = await request(app).get('/api/events');
  expect(res.status).toBe(403);
  expect(res.body.error.code).toBe('GATEWAY_REQUIRED');
});

test('gateway meneruskan request ke API dengan envelope yang sama', async () => {
  const res = await request(gateway).get('/api/events');
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({ success: true, data: expect.any(Array), requestId: expect.any(String) });
});

test('gateway menolak rute, method, content-type, dan ukuran yang tidak diizinkan', async () => {
  expect((await request(gateway).get('/api/rahasia')).status).toBe(404);
  expect((await request(gateway).patch('/api/events/1')).status).toBe(405);
  expect((await request(gateway).post('/api/auth/login').type('form').send('a=1')).status).toBe(415);
  expect((await request(gateway).post('/api/auth/login').send({ x: 'a'.repeat(11000) })).status).toBe(413);
});

test('JSON rusak dijawab 400 dan endpoint API tak dikenal 404', async () => {
  const broken = await request(gateway).post('/api/auth/login').set('content-type', 'application/json').send('{"email":');
  expect(broken.status).toBe(400);
  expect(broken.body.error.code).toBe('INVALID_JSON');
  expect((await api('get', '/api/tidak-ada')).status).toBe(404);
});

test('gateway menjawab 502 jika layanan mati', async () => {
  const res = await request(createGateway({ apiUrl: 'http://127.0.0.1:1' })).get('/api/events');
  expect(res.status).toBe(502);
});

test('rate limit mengembalikan 429 dengan envelope standar', async () => {
  const limited = express().get('/x', limiter(3), (req, res) => res.send('ok'));
  const results = [];
  for (let i = 0; i < 4; i += 1) results.push(await request(limited).get('/x'));
  expect(results.map((r) => r.status)).toEqual([200, 200, 200, 429]);
  expect(results[3].body.error.code).toBe('RATE_LIMITED');
});

test('Vercel Middleware memvalidasi dan meneruskan request', () => {
  const script = `
    process.env.API_ORIGIN = 'https://api.example.com';
    process.env.GATEWAY_SECRET = 'rahasia';
    import(${JSON.stringify(require('url').pathToFileURL(path.resolve(__dirname, '../middleware.js')).href)}).then(({ default: run }) => {
      const ok = run(new Request('https://app.example.com/api/events?page=2', { headers: { 'x-gateway-secret': 'palsu' } }));
      const bad = run(new Request('https://app.example.com/api/rahasia'));
      console.log(JSON.stringify({
        target: ok.headers.get('x-middleware-rewrite'),
        secret: ok.headers.get('x-middleware-request-x-gateway-secret'),
        bad: bad.status,
      }));
    });`;
  const output = JSON.parse(execFileSync(process.execPath, ['-e', script], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  expect(output).toEqual({ target: 'https://api.example.com/api/events?page=2', secret: 'rahasia', bad: 404 });
});
