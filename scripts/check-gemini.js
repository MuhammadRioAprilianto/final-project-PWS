// Memastikan GEMINI_API_KEY dan GEMINI_MODEL bisa dipakai: npm run ai:check
const env = require('../src/config/env');
const gemini = require('../src/services/ai/gemini');

async function main() {
  if (!gemini.enabled()) throw new Error('GEMINI_API_KEY belum diisi di .env');
  console.log(`Menghubungi Gemini dengan model ${env.ai.model} ...`);
  const reply = await gemini.generate({
    pertanyaan: 'Bagaimana cara mendaftar event?',
    data: { panduan: 'Masuk, buka menu Event, pilih Daftar, isi data diri, lalu simpan.', event: [] },
  });
  console.log('Berhasil. Jawaban:', reply.answer);
}

main().catch((error) => {
  console.error('Gagal:', error.message);
  process.exitCode = 1;
});
