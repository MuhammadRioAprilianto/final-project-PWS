# Deployment (VPS Ubuntu)

Panduan ini belum dijalankan pada VPS, Vercel, atau tailnet Anda. Verifikasi setiap langkah.

## 1. VPS dan database

```bash
sudo apt update && sudo apt install -y nginx postgresql
# pasang Node.js 22 LTS, lalu:
sudo npm install -g pm2
sudo -u postgres psql -c "CREATE USER eventman WITH PASSWORD 'ganti-password-kuat';"
sudo -u postgres psql -c "CREATE DATABASE eventman OWNER eventman;"
```

Salin proyek ke VPS, lalu:

```bash
npm ci --omit=dev
npm run env:init
nano .env
#   NODE_ENV=production
#   DB_USER=eventman  DB_PASSWORD=...  ADMIN_PASSWORD=(wajib diganti)
#   COOKIE_SECURE=true
#   TRUST_PROXY=1  GATEWAY_HOST=127.0.0.1   (opsi A)
npm run db:migrate && npm run db:seed
pm2 start ecosystem.config.js && pm2 save && pm2 startup
pm2 status && pm2 logs
```

## 2A. Semua di VPS

```bash
sudo cp deploy/nginx/eventman-gateway.conf /etc/nginx/sites-available/eventman
sudo ln -s /etc/nginx/sites-available/eventman /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt install -y certbot python3-certbot-nginx && sudo certbot --nginx
```

## 2B. Gateway di Vercel

1. Di VPS pakai `deploy/nginx/eventman-api.conf`, aktifkan HTTPS, dan hapus `eventman-gateway`
   dari `ecosystem.config.js`, lalu jalankan `pm2 delete eventman-gateway && pm2 save`.
2. Impor repository ke Vercel (framework: Other). `.vercelignore` membuat hanya UI dan middleware yang diunggah.
3. Environment Variables di Vercel: `API_ORIGIN=https://api.domain-anda.com` dan `GATEWAY_SECRET`
   (harus sama persis dengan `.env` VPS).
4. Deploy. Uji `https://proyek-anda.vercel.app/api/events`.

Rate limit di middleware dihitung per instance; rate limit di API menjadi lapisan kedua.

## 3. Tailscale (akses privat)

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4
```

Pasang Tailscale juga di laptop Anda. Edit `deploy/nginx/eventman-private.conf` (ganti `100.x.y.z`),
salin ke `sites-enabled`, lalu reload Nginx.

Agar Nginx tetap bisa start setelah reboot walau alamat Tailscale belum siap:

```bash
echo 'net.ipv4.ip_nonlocal_bind=1' | sudo tee /etc/sysctl.d/99-eventman.conf
sudo sysctl --system
```

Firewall (pastikan SSH lewat Tailscale sudah berhasil sebelum mengaktifkan):

```bash
sudo ufw allow 80,443/tcp
sudo ufw allow in on tailscale0
sudo ufw enable
```

Akses database dari laptop lewat SSH tunnel: `ssh -L 5433:127.0.0.1:5432 user@100.x.y.z`.

Jika PostgreSQL berada di server lain: atur `listen_addresses` ke IP Tailscale server database,
tambahkan `host eventman eventman 100.64.0.0/10 scram-sha-256` pada `pg_hba.conf`,
dan isi `DB_HOST` dengan IP Tailscale tersebut.

## 4. Verifikasi

| Uji | Hasil yang diharapkan |
|---|---|
| `curl https://domain/api/events` | 200 |
| `curl https://api.domain/api/events` (opsi B, tanpa secret) | 403 GATEWAY_REQUIRED |
| `curl http://IP-PUBLIK:4000/health` | gagal terhubung |
| `curl http://IP-PUBLIK:5432` | gagal terhubung |
| `curl http://100.x.y.z:8080/health/db` dari tailnet | 200 database up |
| perintah yang sama dari luar tailnet | gagal |
| `pm2 kill` lalu reboot VPS | layanan hidup kembali |
