const env = require('../config/env');
const eventRepository = require('../repositories/event.repository');
const categoryRepository = require('../repositories/category.repository');
const registrationRepository = require('../repositories/registration.repository');
const rules = require('./ai/rules');
const gemini = require('./ai/gemini');
const guard = require('./ai/guard');
const { range } = require('./ai/period');

const STATIC_REPLIES = {
  greeting: 'Halo. Saya asisten EventMan. Anda bisa menanyakan event terdekat, event per kategori atau lokasi, dan cara mengelola pendaftaran.',
  help_register: 'Cara mendaftar: 1) Masuk atau buat akun peserta. 2) Buka halaman Event. 3) Pilih "Daftar" pada event yang diinginkan. 4) Isi nama, alamat, dan nomor telepon, lalu simpan.',
  help_edit: 'Untuk mengubah data pendaftaran, masuk lalu buka "Pendaftaran Saya", pilih "Ubah", perbarui data, dan simpan. Perubahan hanya bisa dilakukan sebelum event berlangsung.',
  help_cancel: 'Untuk membatalkan pendaftaran, masuk lalu buka "Pendaftaran Saya" dan pilih "Batalkan". Pembatalan hanya bisa dilakukan sebelum event berlangsung.',
  help_account: 'Buka menu "Masuk". Untuk akun baru isi nama, email, dan password (minimal 8 karakter, berisi huruf dan angka).',
  help_password: 'Fitur lupa atau ganti password belum tersedia. Silakan hubungi pengelola aplikasi.',
  out_of_scope: 'Maaf, saya hanya dapat membantu hal yang berkaitan dengan EventMan: informasi event, kategori, kuota, pendaftaran, dan akun.',
};

const formatDate = (date) =>
  new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeStyle: 'short', timeZone: env.timezone }).format(date);

const describe = (event, index) =>
  `${index + 1}. ${event.name} (${event.category}) - ${formatDate(event.eventDate)}, ${event.location}. Sisa kuota ${event.remainingQuota} dari ${event.quota}.`;

// Data yang boleh dilihat Gemini. Nama, alamat, telepon, dan email peserta tidak pernah disertakan.
async function buildContext(categories, user) {
  const [{ rows }, mine] = await Promise.all([
    eventRepository.findMany({ upcoming: true }, { limit: 50, offset: 0 }),
    user?.role === 'peserta' ? registrationRepository.findByUser(user.id) : [],
  ]);
  return {
    events: rows,
    data: {
      waktuSekarang: formatDate(new Date()),
      panduan: ['help_register', 'help_edit', 'help_cancel', 'help_account', 'help_password'].map((key) => STATIC_REPLIES[key]),
      kategori: categories.map((c) => c.name),
      event: rows.map((e) => ({
        id: e.id, nama: e.name, kategori: e.category, waktu: formatDate(e.eventDate), tempat: e.location,
        kuota: e.quota, sisaKuota: e.remainingQuota, deskripsi: e.description.slice(0, 200),
      })),
      pengguna: user ? { sudahMasuk: true, peran: user.role } : { sudahMasuk: false },
      pendaftaranSaya: mine.map((r) => ({ event: r.eventName, waktu: formatDate(r.eventDate), tempat: r.eventLocation })),
    },
  };
}

// Penghitung harian di memori (per proses) untuk melindungi kuota API.
const usage = { day: '', count: 0 };
function withinDailyLimit() {
  const day = new Date().toISOString().slice(0, 10);
  if (usage.day !== day) Object.assign(usage, { day, count: 0 });
  usage.count += 1;
  return usage.count <= env.ai.dailyLimit;
}

async function askGemini(message, categories, user) {
  const { events, data } = await buildContext(categories, user);
  const raw = await gemini.generate({ pertanyaan: guard.redact(message), data });
  const reply = guard.checkReply(raw, new Set(events.map((e) => e.id)));
  if (!reply.inScope) {
    return { reply: STATIC_REPLIES.out_of_scope, intent: 'out_of_scope', events: [], source: 'gemini' };
  }
  // Rincian event diambil dari database, bukan dari teks model.
  const selected = reply.eventIds.map((id) => events.find((e) => e.id === id));
  return { reply: reply.answer, intent: 'answer', events: selected, source: 'gemini' };
}

// Asisten bawaan: dipakai jika Gemini tidak dikonfigurasi, gagal, atau melewati batas.
async function askRules(message, categories, user) {
  const query = rules.detect(message, categories.map((c) => c.name));
  const answer = (reply, events = []) => ({ reply, intent: query.intent, events, source: 'rules' });

  if (STATIC_REPLIES[query.intent]) return answer(STATIC_REPLIES[query.intent]);

  if (query.intent === 'categories') {
    return answer(`Kategori yang tersedia: ${categories.map((c) => c.name).join(', ')}.`);
  }

  if (query.intent === 'my_registrations') {
    if (!user) return answer('Silakan masuk terlebih dahulu untuk melihat pendaftaran Anda.');
    const mine = await registrationRepository.findByUser(user.id);
    if (!mine.length) return answer('Anda belum terdaftar pada event mana pun.');
    return answer(`Pendaftaran Anda:\n${mine.map((r, i) => `${i + 1}. ${r.eventName} - ${formatDate(r.eventDate)}, ${r.eventLocation}.`).join('\n')}`);
  }

  const category = categories.find((c) => c.name.toLowerCase() === query.category?.toLowerCase());
  const { rows } = await eventRepository.findMany(
    {
      upcoming: true,
      categoryId: category?.id,
      location: query.location || undefined,
      q: query.intent === 'search' ? query.keyword || undefined : undefined,
      ...range(query.period, env.timezone),
    },
    { limit: 5, offset: 0 }
  );
  if (!rows.length) return answer('Tidak ditemukan event mendatang yang sesuai dengan pencarian Anda.');
  const heading = query.intent === 'nearest' ? 'Event terdekat' : 'Event yang sesuai';
  return answer(`${heading}:\n${rows.map(describe).join('\n')}`, rows);
}

async function chat(message, user) {
  if (guard.isAttack(message)) {
    return { reply: STATIC_REPLIES.out_of_scope, intent: 'out_of_scope', events: [], source: 'guard' };
  }
  const categories = await categoryRepository.findAll();
  if (gemini.enabled() && withinDailyLimit()) {
    try {
      return await askGemini(message, categories, user);
    } catch (error) {
      console.warn('[ai] beralih ke asisten bawaan:', error.message);
    }
  }
  return askRules(message, categories, user);
}

module.exports = { chat };
