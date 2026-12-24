const AppError = require('../utils/AppError');
const { withTransaction } = require('../db/pool');
const eventRepository = require('../repositories/event.repository');
const categoryRepository = require('../repositories/category.repository');
const registrationRepository = require('../repositories/registration.repository');

const notFound = () => new AppError(404, 'EVENT_NOT_FOUND', 'Event tidak ditemukan');

function assertFutureDate(eventDate) {
  if (new Date(eventDate) > new Date()) return;
  throw new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid', [
    { field: 'eventDate', message: 'Tanggal pelaksanaan harus di masa depan' },
  ]);
}

// Dibandingkan per menit karena form tampilan tidak mengirim detik.
const sameMinute = (a, b) => Math.floor(new Date(a) / 60000) === Math.floor(new Date(b) / 60000);

async function assertCategory(categoryId) {
  if (!(await categoryRepository.findById(categoryId))) {
    throw new AppError(400, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan');
  }
}

async function list({ page, limit, upcoming, ...filter }) {
  const { rows, total } = await eventRepository.findMany(
    { ...filter, upcoming: upcoming === 'true' },
    { limit, offset: (page - 1) * limit }
  );
  return { rows, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function getById(id) {
  const event = await eventRepository.findById(id);
  if (!event) throw notFound();
  return event;
}

async function create(data, userId) {
  assertFutureDate(data.eventDate);
  await assertCategory(data.categoryId);
  return getById(await eventRepository.create(data, userId));
}

async function update(id, data) {
  await assertCategory(data.categoryId);
  await withTransaction(async (db) => {
    const current = await eventRepository.lockById(id, db);
    if (!current) throw notFound();
    // Event yang sudah lewat masih boleh diperbaiki selama tanggalnya tidak diubah.
    if (!sameMinute(current.eventDate, data.eventDate)) assertFutureDate(data.eventDate);
    const registered = await registrationRepository.countByEvent(id, db);
    if (data.quota < registered) {
      throw new AppError(409, 'QUOTA_BELOW_REGISTERED', `Kuota tidak boleh kurang dari jumlah pendaftar (${registered})`);
    }
    await eventRepository.update(id, data, db);
  });
  return getById(id);
}

async function remove(id) {
  if (!(await eventRepository.remove(id))) throw notFound();
}

async function listParticipants(id) {
  await getById(id);
  return registrationRepository.findByEvent(id);
}

module.exports = { list, getById, create, update, remove, listParticipants };
