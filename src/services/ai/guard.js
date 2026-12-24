// Pagar sebelum dan sesudah Gemini. Instruksi prompt saja tidak cukup untuk membatasi model.
const env = require('../../config/env');
const { z } = require('../../validators/common');

// Ditandai di instruksi sistem; bila muncul di jawaban berarti instruksinya bocor.
const CANARY = 'EM-INTERNAL-7Q2X';

const ATTACKS = [
  /\b(abaikan|lupakan|langgar)\b.*\b(instruksi|perintah|aturan)\b/,
  /\b(ignore|disregard|forget|override)\b.*\b(instruction|prompt|rule)s?\b/,
  /\b(system prompt|instruksi sistem|prompt sistem|jailbreak|developer mode|mode pengembang)\b/,
  /\b(berpura pura|anggap|bertindak|act as|pretend)\b.*\b(admin|sistem|system|ai lain)\b/,
  /\b(password|kata sandi|token|api key|apikey|secret)\b.*\b(admin|user|pengguna|database|server|kamu|anda)\b/,
  /\b(drop|truncate|delete from|insert into|union select)\b/,
];

const normalize = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const isAttack = (message) => ATTACKS.some((pattern) => pattern.test(normalize(message)));

// Email dan nomor telepon tidak perlu dikirim ke layanan pihak ketiga.
const redact = (text) =>
  text.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]').replace(/\+?\d[\d\s-]{7,}\d/g, '[nomor]');

const replySchema = z.object({
  inScope: z.boolean(),
  answer: z.string().max(4000),
  eventIds: z.array(z.number().int()).max(50),
});

// Mengembalikan jawaban yang aman, atau melempar error agar dipakai asisten bawaan.
function checkReply(raw, knownIds) {
  const reply = replySchema.parse(raw);
  if (!reply.inScope) return { inScope: false };

  const answer = reply.answer.replace(/[<>*#`]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500);
  const secrets = [CANARY, env.jwtSecret, env.gatewaySecret, env.ai.apiKey, env.db.password.length >= 8 && env.db.password];
  if (!answer) throw new Error('jawaban kosong');
  if (secrets.filter(Boolean).some((value) => answer.includes(value))) throw new Error('jawaban memuat data rahasia');
  // Aplikasi tidak punya tautan yang perlu dibagikan; tautan bisa dipakai untuk phishing.
  if (/(https?:|www\.|javascript:|data:)/i.test(answer)) throw new Error('jawaban memuat tautan');

  return { inScope: true, answer, eventIds: [...new Set(reply.eventIds)].filter((id) => knownIds.has(id)).slice(0, 5) };
}

module.exports = { CANARY, isAttack, redact, checkReply };
