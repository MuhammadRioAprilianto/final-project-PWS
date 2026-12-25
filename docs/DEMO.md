# Panduan demo dan penelusuran masalah

## Alur demo
1. `npm test`: jelaskan tiap berkas (auth, events, ai, gateway).
2. Login admin: tambah, ubah, hapus event.
3. Daftar akun peserta: daftar event, ubah data, batalkan.
4. Asisten: "event terdekat", "event kategori workshop", "siapa presiden?" (ditolak).
5. Postman: tunjukkan 401, 403, 409, dan envelope yang sama.
6. Akses `http://127.0.0.1:4000/api/events` langsung: 403, hanya gateway yang boleh.

## Menelusuri masalah
Setiap response punya `requestId`; cari ID yang sama pada log (`pm2 logs eventman-api`).

| Gejala | Periksa |
|---|---|
| `password authentication failed` | DB_PASSWORD di `.env` |
| `ECONNREFUSED 5432` | PostgreSQL belum berjalan |
| `EADDRINUSE` | port 3000/4000 dipakai proses lain |
| 502 di gateway | API mati atau API_URL salah |
| 403 GATEWAY_REQUIRED | GATEWAY_SECRET berbeda, atau mengakses API langsung |
| Logout sendiri setelah refresh | COOKIE_SECURE=true tetapi diakses lewat HTTP |
| 429 | rate limit; tunggu atau naikkan RATE_MAX_* |

## Keputusan teknis (siap ditanya)
- SQL langsung dengan `pg`, bukan ORM: query terlihat jelas dan penguncian kuota mudah dikendalikan.
- Sesi diperiksa di database tiap request: satu query tambahan, ditukar dengan logout yang langsung berlaku.
- Refresh token acak (bukan JWT): bisa dicabut dan dirotasi.
- Gemini hanya menerima data publik event dan dipagari sebelum serta sesudah dipanggil; jika gagal, asisten bawaan menjawab.
- Gateway terpisah dari API: validasi dan rate limit di pintu masuk, API tetap privat.

## Kontribusi individual
Isi sendiri sesuai yang benar-benar Anda kerjakan. Gunakan Git dan commit per perubahan sebagai bukti.

| Nama | Bagian | Commit |
|---|---|---|
|  |  |  |
