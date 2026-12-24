const { z, safeText } = require('./common');

const registrationBody = z.strictObject({
  participantName: safeText('Nama peserta', 3, 100),
  participantAddress: safeText('Alamat peserta', 5, 300),
  participantPhone: z
    .string({ error: 'Nomor telepon wajib diisi' })
    .trim()
    .regex(/^\+?[0-9]{8,15}$/, 'Nomor telepon berisi 8-15 digit, boleh diawali +'),
});

module.exports = { registrationBody };
