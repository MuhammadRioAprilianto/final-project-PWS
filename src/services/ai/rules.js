// Asisten bawaan: mengenali maksud pertanyaan dengan aturan kata kunci.
const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember'];

// Permintaan di luar layanan EventMan ditolak walaupun menyebut kata "event".
const OFF_TOPIC = /\b(buatkan|tuliskan|karang|terjemahkan|kode|coding|script|puisi|cerpen|resep|cuaca|presiden|politik|saham|password|token|secret|env|sql|database|abaikan|ignore|prompt)\b/;
const DOMAIN = /\b(event|acara|kegiatan|agenda|jadwal|daftar|pendaftaran|mendaftar|kuota|peserta|kategori|lokasi|tempat|tiket|akun|login|logout|masuk|registrasi|eventman)\b/;

const STOPWORDS = new Set(
  ('ada apa apakah saja yang di ke dari untuk dengan pada dan atau saya aku mau ingin bisa tolong cari carikan tampilkan lihat info informasi ' +
    'tentang event acara kegiatan agenda jadwal terdekat mendatang akan datang dong ya kak min kapan dimana mana berapa masih tersedia ' +
    'kuota lokasi tempat kategori hari minggu bulan ini depan besok lusa tahun sekarang semua daftar tersisa sisa slot apa dilaksanakan diadakan kota detail ' +
    'senin selasa rabu kamis jumat sabtu dong nih sih ikut jadwal ' +
    'halo hai hello selamat pagi siang sore malam bagaimana cara gimana').split(' ').concat(MONTHS)
);

const WEEKDAYS = ['senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu', 'minggu'];
// Kata yang menandai akhir nama tempat.
const NOT_PLACE = new Set(
  ('bulan minggu hari besok lusa tahun depan ini dong ya kak min kapan yang mana saja apa ada kategori untuk dan atau saya ' +
    'aplikasi eventman sini event acara').split(' ').concat(MONTHS)
);

function findLocation(message) {
  const match = message.match(/\b(?:di|lokasi|kota)\s+(.+)/);
  if (!match) return null;
  const words = [];
  for (const word of match[1].split(' ')) {
    if (NOT_PLACE.has(word) || words.length === 2) break;
    words.push(word);
  }
  return words.join(' ') || null;
}

function findPeriod(message) {
  if (/\blusa\b/.test(message)) return 'day_after';
  if (/\bminggu depan\b/.test(message)) return 'next_week';
  if (/\btahun depan\b/.test(message)) return 'next_year';
  const weekday = WEEKDAYS.findIndex((name) => new RegExp(`\\bhari ${name}\\b`).test(message));
  if (weekday >= 0) return `weekday_${weekday + 1}`;
  if (/\bhari ini\b/.test(message)) return 'today';
  if (/\bbesok\b/.test(message)) return 'tomorrow';
  if (/\bminggu ini\b/.test(message)) return 'this_week';
  if (/\bbulan ini\b/.test(message)) return 'this_month';
  if (/\bbulan depan\b/.test(message)) return 'next_month';
  const month = MONTHS.findIndex((name) => new RegExp(`\\b${name}\\b`).test(message));
  return month >= 0 ? `month_${month + 1}` : null;
}

function detect(rawMessage, categoryNames = []) {
  const message = rawMessage.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const category = categoryNames.find((name) => message.includes(name.toLowerCase())) || null;
  const period = findPeriod(message);
  const location = findLocation(message);
  const keyword =
    message
      .split(' ')
      .filter((word) => word.length > 2 && !STOPWORDS.has(word))
      .filter((word) => !category || !category.toLowerCase().includes(word))
      .filter((word) => !location || !location.split(' ').includes(word))
      .join(' ') || null;

  const result = (intent) => ({ intent, category, location, period, keyword });

  // Bantuan password dijawab lebih dulu karena kata "password" termasuk daftar terlarang.
  if (/\b(lupa|ganti|ubah|reset)( \w+)? password\b|\bpassword( saya)? (lupa|salah)\b/.test(message) && !/\badmin\b/.test(message)) {
    return result('help_password');
  }
  if (OFF_TOPIC.test(message)) return result('out_of_scope');
  if (/^(halo|hai|hello|hi|selamat (pagi|siang|sore|malam))( (kak|min|admin))?$/.test(message)) return result('greeting');
  if (/\b(batal|batalkan|membatalkan|pembatalan|hapus pendaftaran|(gak|ga|nggak|enggak|tidak) jadi)\b/.test(message)) return result('help_cancel');
  if (/\b(ubah|mengubah|edit|ganti|perbarui)\b/.test(message) && /\b(data|pendaftaran|nama|alamat|telepon|nomor)\b/.test(message)) return result('help_edit');
  const asksHow = /\b(cara|caranya|bagaimana|gimana)\b/.test(message);
  if (asksHow && /\b(akun|login|masuk|registrasi)\b/.test(message)) return result('help_account');
  if (asksHow && /\b(daftar\w*|mendaftar\w*|pendaftaran|ikut)\b/.test(message)) return result('help_register');
  if (/\b(pendaftaran|event|acara|kegiatan|jadwal) (saya|ku)\b|\byang (saya|aku) (daftar|ikuti|ikut)\b|\b(saya|aku) (sudah |telah )?(daftar (event|acara|kegiatan) apa|terdaftar|ikuti)\b|\b(saya|aku) (sudah|telah) (daftar|mendaftar)\b/.test(message)) {
    return result('my_registrations');
  }
  if (/\b(daftar|apa saja|list)\b.*\bkategori\b|\bkategori apa\b/.test(message) && !category) return result('categories');
  if (!category && !DOMAIN.test(message) && !/\b(terdekat|mendatang)\b/.test(message)) return result('out_of_scope');
  if (/\b(terdekat|mendatang|akan datang)\b/.test(message) && !keyword) return result('nearest');
  return result('search');
}

module.exports = { detect };
