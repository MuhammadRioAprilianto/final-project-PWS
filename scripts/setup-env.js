// Membuat .env dari .env.example dan mengisi rahasia acak. Tidak menimpa .env yang sudah ada.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const target = path.join(root, '.env');

if (fs.existsSync(target)) {
  console.log('.env sudah ada, tidak diubah.');
} else {
  const content = fs
    .readFileSync(path.join(root, '.env.example'), 'utf8')
    .replace(/__GENERATE__/g, () => crypto.randomBytes(48).toString('hex'));
  fs.writeFileSync(target, content, { mode: 0o600 });
  console.log('.env dibuat. Periksa DB_PASSWORD dan ADMIN_PASSWORD bila perlu.');
}
