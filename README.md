# EventMan

Aplikasi web manajemen event organisasi: Express.js, PostgreSQL, gateway, dan asisten AI.

## Menjalankan (lokal)

Kebutuhan: Node.js 22 atau lebih baru dan PostgreSQL 13+ yang sedang berjalan.

```bash
npm install            # JANGAN jalankan "npm init"; package.json sudah ada
npm run env:init       # membuat .env dengan rahasia acak
# buka .env, sesuaikan DB_PASSWORD (dan ADMIN_PASSWORD bila mau)
npm run setup          # membuat database, migrasi, seed
npm run dev            # API :4000 dan gateway :3000
```

Buka http://localhost:3000. Admin awal: `admin@eventman.local` / `Admin12345!` (atur di `.env` sebelum `setup`).
Akun peserta dibuat lewat menu "Masuk".

Belum punya PostgreSQL? Jalankan `docker compose up -d` setelah `env:init`.

| Perintah | Fungsi |
|---|---|
| `npm run dev` / `npm start` | menjalankan API + gateway (dev memakai auto-reload) |
| `npm run db:migrate` | menerapkan migrasi baru |
| `npm run db:seed` | kategori, admin, contoh event (contoh tidak dibuat di production) |
| `npm test` | Jest + Supertest pada database `eventman_test` (isinya dikosongkan setiap test) |

Mengubah `ADMIN_PASSWORD` setelah seed tidak mengubah akun yang sudah ada.

## Arsitektur

```
Browser -> Gateway (Express) atau Vercel Middleware -> API (privat) -> PostgreSQL
             validasi, rate limit, header rahasia      route -> controller -> service -> repository
```

```
src/
  routes/        daftar endpoint + middleware per endpoint
  controllers/   membaca request, mengirim response
  services/      aturan bisnis (kuota, kepemilikan, sesi, AI)
  repositories/  seluruh query SQL (parameterized)
  validators/    skema input (Zod)
  middlewares/   auth, role, keamanan, rate limit, error handler
  db/            koneksi, migrasi, seed
gateway/         API gateway
middleware.js    Vercel Routing Middleware
public/          tampilan (HTML, CSS, JavaScript tanpa framework)
tests/           Jest + Supertest
deploy/          Nginx
```

## Database

- `users` 1..n `registrations` n..1 `events` n..1 `categories`; `users` 1..n `refresh_tokens`.
- Satu peserta hanya satu pendaftaran per event (`UNIQUE (event_id, user_id)`).
- Kuota dijaga dengan transaksi dan `SELECT ... FOR UPDATE`, sehingga aman untuk request bersamaan.
- Menghapus event menghapus pendaftarannya (`CASCADE`); kategori yang dipakai tidak bisa dihapus (`RESTRICT`).

## Format response

```json
{ "success": true, "message": "Berhasil", "data": {}, "meta": {}, "requestId": "..." }
{ "success": false, "message": "Input tidak valid", "error": { "code": "VALIDATION_ERROR", "details": [] }, "requestId": "..." }
```

## Endpoint

| Method | Path | Akses | Sukses |
|---|---|---|---|
| POST | /api/auth/register | publik | 201 |
| POST | /api/auth/login | publik | 200 |
| POST | /api/auth/refresh | cookie refresh | 200 |
| POST | /api/auth/logout | cookie refresh | 200 |
| POST | /api/auth/logout-all | login | 200 |
| GET | /api/auth/me | login | 200 |
| GET | /api/categories | publik | 200 |
| POST, PUT, DELETE | /api/categories(/:id) | admin | 201, 200, 200 |
| GET | /api/events?q=&location=&categoryId=&upcoming=&page=&limit= | publik | 200 |
| GET | /api/events/:id | publik | 200 |
| POST, PUT, DELETE | /api/events(/:id) | admin | 201, 200, 200 |
| GET | /api/events/:id/registrations | admin | 200 |
| POST | /api/events/:id/registrations | peserta | 201 |
| GET | /api/registrations/me | peserta | 200 |
| GET, PUT, DELETE | /api/registrations/:id | peserta pemilik | 200 |
| POST | /api/ai/chat | publik (login opsional) | 200 |
| GET | /health | publik | 200 |

Body event: `name, eventDate (ISO 8601), location, quota, categoryId, description`.
Body pendaftaran: `participantName, participantAddress, participantPhone`.

Error: 400 validasi/JSON, 401 belum login/token, 403 hak akses, 404 tidak ada, 405 method (gateway),
409 konflik (email ganda, kuota penuh, sudah terdaftar, event lewat), 413 terlalu besar, 415 bukan JSON,
429 rate limit, 500, 502/504 layanan tidak tersedia.

Postman: impor `docs/EventMan.postman_collection.json`, lalu jalankan folder berurutan dari atas.

## Autentikasi

- Password di-hash bcrypt. Register selalu menghasilkan role `peserta`.
- Access token JWT (HS256, 15 menit) dikirim lewat header `Authorization: Bearer`.
- Refresh token acak (7 hari) di cookie `httpOnly; SameSite=Strict`; database hanya menyimpan hash.
- Setiap refresh memutar token. Token lama yang dipakai ulang mencabut seluruh sesi.
- Logout langsung membatalkan access token karena sesi diperiksa pada setiap request.

## Keamanan

| Ancaman | Penanganan |
|---|---|
| SQL injection | semua nilai memakai parameter `$1, $2`; wildcard LIKE di-escape |
| XSS / tag HTML | input berisi `<` `>` ditolak, UI memakai `textContent`, Content-Security-Policy |
| Pencurian token | access token hanya di memori, refresh token di cookie httpOnly |
| CSRF | cookie SameSite=Strict, body wajib JSON, aksi data memakai Bearer token |
| Brute force | rate limit login/register, pesan login seragam |
| IDOR | pendaftaran milik orang lain dijawab 404 |
| Mass assignment | skema menolak field tak dikenal |
| DoS sederhana | batas body 10 KB, timeout query dan proxy, rate limit |
| Kebocoran informasi | stack trace hanya di log server, rahasia hanya di `.env` |

Tidak ada aplikasi yang kebal sepenuhnya. Untuk production tambahkan HTTPS, pembaruan paket
(`npm audit --omit=dev`), backup database, dan user PostgreSQL khusus (bukan `postgres`).

## Asisten AI (Google Gemini)

Isi di `.env` lalu uji:

```bash
GEMINI_API_KEY=kunci-anda        # https://aistudio.google.com/apikey
GEMINI_MODEL=gemini-3.8-flash    # ganti bila akun Anda memakai model lain
npm run ai:check                 # memastikan key dan model bisa dipakai
```

Restart aplikasi setelah mengubah `.env`. Di bawah setiap jawaban tertulis `(Gemini)` atau `(asisten bawaan)`.

Alur: `browser -> gateway -> API -> Gemini`. API key hanya ada di server.

| Pembatas | Keterangan |
|---|---|
| Filter sebelum Gemini | upaya mengabaikan instruksi, meminta prompt sistem atau password langsung ditolak |
| Instruksi sistem | hanya topik EventMan, fakta hanya dari database, teks pengguna dan event dianggap data |
| Format jawaban | JSON dengan penanda `inScope`; di luar konteks diganti penolakan baku |
| Filter sesudah Gemini | jawaban berisi tautan atau data rahasia dibuang; ID event dicocokkan dengan database |
| Tanpa aksi | Gemini tidak bisa mengubah data dan tidak punya akses ke database |
| Privasi | nama, alamat, telepon, email peserta tidak dikirim; email dan nomor pada pertanyaan disamarkan |
| Kuota | maks. 300 karakter, rate limit per IP, batas harian `GEMINI_DAILY_LIMIT` |

Jika key kosong, Gemini gagal, atau batas tercapai, asisten bawaan (aturan kata kunci) menjawab.

Keterbatasan: pembatas mengurangi risiko, bukan menghilangkannya; teks Gemini bisa keliru, karena itu data
event dari database ditampilkan di bawah jawaban. Setiap pertanyaan berdiri sendiri (tanpa riwayat chat),
dan hanya 50 event mendatang terdekat yang diberikan ke model. Yang dikirim ke Google: pertanyaan, data event,
serta nama/waktu/tempat event yang diikuti pengguna. Periksa ketentuan penggunaan data pada paket Gemini Anda.

Deployment: lihat [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Panduan demo: [docs/DEMO.md](docs/DEMO.md).

Use case diagram:

<img width="430" height="317" alt="image" src="https://github.com/user-attachments/assets/97544a89-8e06-4d03-96d2-d931d041829b" />

Entity relational diagram:
<img width="2480" height="1500" alt="EventMan-ERD" src="https://github.com/user-attachments/assets/50f22fa2-b9f1-4713-b42d-e3ab52a5ee33" />
