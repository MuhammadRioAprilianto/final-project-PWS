const { z, safeText, positiveInt } = require('./common');

const eventBody = z.strictObject({
  name: safeText('Nama kegiatan', 3, 150),
  // Aturan "harus di masa depan" ada di service karena bergantung pada data lama saat update.
  eventDate: z.iso.datetime({ offset: true, error: 'Tanggal pelaksanaan harus berformat ISO 8601, contoh 2027-01-20T09:00:00+07:00' }),
  location: safeText('Tempat', 3, 200),
  quota: z.number({ error: 'Kuota harus berupa angka' }).int('Kuota harus bilangan bulat').min(1).max(100000),
  categoryId: z.number({ error: 'categoryId harus berupa angka' }).int().positive(),
  description: safeText('Deskripsi', 10, 2000),
});

const listQuery = z.strictObject({
  q: safeText('Kata kunci', 1, 100).optional(),
  location: safeText('Tempat', 1, 100).optional(),
  categoryId: positiveInt.optional(),
  upcoming: z.enum(['true', 'false']).default('false'),
  page: positiveInt.default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

const categoryBody = z.strictObject({ name: safeText('Nama kategori', 3, 50) });

module.exports = { eventBody, listQuery, categoryBody };
