const { z, safeText } = require('./common');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Format email tidak valid'));

// bcrypt hanya memproses 72 byte pertama, sehingga password yang lebih panjang ditolak.
const password = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Password maksimal 72 byte');

const register = z.strictObject({
  name: safeText('Nama', 3, 100),
  email,
  password: password
    .refine((value) => /[A-Za-z]/.test(value), 'Password harus mengandung huruf')
    .refine((value) => /[0-9]/.test(value), 'Password harus mengandung angka'),
});

const login = z.strictObject({ email, password: z.string().min(1, 'Password wajib diisi').max(200) });

module.exports = { register, login };
