// Vercel Routing Middleware: validasi, rate limit, lalu meneruskan /api/* ke VPS.
// Environment pada Vercel: API_ORIGIN (contoh https://api.domain-anda.com) dan GATEWAY_SECRET.
import { rewrite, ipAddress } from '@vercel/functions';

export const config = { runtime: 'nodejs', matcher: '/api/:path*' };

const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'DELETE'];
const ROUTES = /^\/api\/(auth|events|registrations|categories|ai)(\/|$)/;
const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 300;
const LOGIN_LIMIT = 20;
// Penghitung di memori berlaku per instance. API di VPS tetap menerapkan rate limit sendiri.
const hits = new Map();

function exceeded(key, limit) {
  const now = Date.now();
  if (hits.size > 10000) hits.clear();
  const entry = hits.get(key);
  if (!entry || entry.reset < now) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

function reject(status, code, message, requestId) {
  return Response.json({ success: false, message, error: { code }, requestId }, { status });
}

export default function middleware(request) {
  const url = new URL(request.url);
  const requestId = crypto.randomUUID();
  const { API_ORIGIN, GATEWAY_SECRET } = process.env;

  if (!API_ORIGIN || !GATEWAY_SECRET) return reject(500, 'GATEWAY_MISCONFIGURED', 'Gateway belum dikonfigurasi', requestId);
  if (!METHODS.includes(request.method)) return reject(405, 'METHOD_NOT_ALLOWED', 'HTTP method tidak diizinkan', requestId);
  if (!ROUTES.test(url.pathname)) return reject(404, 'NOT_FOUND', 'Endpoint tidak ditemukan', requestId);
  if (Number(request.headers.get('content-length') || 0) > 10 * 1024) {
    return reject(413, 'PAYLOAD_TOO_LARGE', 'Ukuran request terlalu besar', requestId);
  }
  const hasBody = Number(request.headers.get('content-length') || 0) > 0;
  if (hasBody && !(request.headers.get('content-type') || '').startsWith('application/json')) {
    return reject(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type harus application/json', requestId);
  }

  const ip = ipAddress(request) || 'unknown';
  const isLogin = /^\/api\/auth\/(login|register)$/.test(url.pathname);
  if (exceeded(ip, LIMIT) || (isLogin && exceeded(`auth:${ip}`, LOGIN_LIMIT))) {
    return reject(429, 'RATE_LIMITED', 'Terlalu banyak permintaan, coba lagi nanti', requestId);
  }

  const headers = new Headers(request.headers);
  headers.set('x-gateway-secret', GATEWAY_SECRET);
  headers.set('x-client-ip', ip);
  headers.set('x-request-id', requestId);
  return rewrite(new URL(url.pathname + url.search, API_ORIGIN), { request: { headers } });
}
