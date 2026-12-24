const AppError = require('../utils/AppError');
const { withTransaction } = require('../db/pool');
const eventRepository = require('../repositories/event.repository');
const registrationRepository = require('../repositories/registration.repository');

const eventPassed = () => new AppError(409, 'EVENT_PASSED', 'Event sudah berlangsung, pendaftaran tidak dapat diubah');

async function register(eventId, userId, data) {
  const id = await withTransaction(async (db) => {
    const event = await eventRepository.lockById(eventId, db);
    if (!event) throw new AppError(404, 'EVENT_NOT_FOUND', 'Event tidak ditemukan');
    if (event.isPast) throw new AppError(409, 'EVENT_PASSED', 'Pendaftaran event ini sudah ditutup');
    if (await registrationRepository.existsForUser(eventId, userId, db)) {
      throw new AppError(409, 'ALREADY_REGISTERED', 'Anda sudah terdaftar pada event ini');
    }
    if ((await registrationRepository.countByEvent(eventId, db)) >= event.quota) {
      throw new AppError(409, 'QUOTA_FULL', 'Kuota event sudah penuh');
    }
    return registrationRepository.create(eventId, userId, data, db);
  });
  return registrationRepository.findById(id);
}

// Data milik pengguna lain dijawab 404 agar keberadaannya tidak bocor (mencegah IDOR).
async function getOwned(id, userId) {
  const registration = await registrationRepository.findById(id);
  if (!registration || registration.userId !== userId) {
    throw new AppError(404, 'REGISTRATION_NOT_FOUND', 'Pendaftaran tidak ditemukan');
  }
  return registration;
}

const listMine = (userId) => registrationRepository.findByUser(userId);

async function update(id, userId, data) {
  const current = await getOwned(id, userId);
  if (current.eventDate <= new Date()) throw eventPassed();
  await registrationRepository.update(id, data);
  return registrationRepository.findById(id);
}

async function cancel(id, userId) {
  const current = await getOwned(id, userId);
  if (current.eventDate <= new Date()) throw eventPassed();
  await registrationRepository.remove(id);
}

module.exports = { register, getOwned, listMine, update, cancel };
