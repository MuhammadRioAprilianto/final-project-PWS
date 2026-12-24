const { z } = require('zod');

// Menolak tag HTML (karakter < dan >) serta karakter kontrol.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

const safeText = (label, min, max) =>
  z
    .string({ error: `${label} wajib diisi` })
    .trim()
    .min(min, `${label} minimal ${min} karakter`)
    .max(max, `${label} maksimal ${max} karakter`)
    .refine((value) => !/[<>]/.test(value), `${label} tidak boleh mengandung tag HTML atau karakter < >`)
    .refine((value) => !CONTROL.test(value), `${label} mengandung karakter yang tidak diizinkan`);

const positiveInt = z.coerce.number().int().positive().max(2147483647);
const idParams = z.object({ id: positiveInt });

module.exports = { z, safeText, positiveInt, idParams };
