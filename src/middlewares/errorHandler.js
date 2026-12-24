const AppError = require('../utils/AppError');
const { failure } = require('../utils/response');

function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', 'Endpoint tidak ditemukan'));
}

const PG_ERRORS = {
  23505: [409, 'CONFLICT', 'Data sudah ada'],
  23503: [409, 'CONFLICT', 'Data masih berelasi dengan data lain atau referensi tidak ditemukan'],
  23514: [400, 'VALIDATION_ERROR', 'Data melanggar aturan database'],
};

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (error instanceof AppError) return failure(res, error);
  if (error.type === 'entity.parse.failed') {
    return failure(res, { status: 400, code: 'INVALID_JSON', message: 'Format JSON tidak valid' });
  }
  if (error.type === 'entity.too.large') {
    return failure(res, { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran request terlalu besar' });
  }
  if (PG_ERRORS[error.code]) {
    const [status, code, message] = PG_ERRORS[error.code];
    return failure(res, { status, code, message });
  }
  if (error.status >= 400 && error.status < 500) {
    return failure(res, { status: error.status, code: 'BAD_REQUEST', message: 'Request tidak dapat diproses' });
  }
  // Detail internal hanya dicatat di server, tidak dikirim ke client.
  console.error(`[error] ${req.id} ${req.method} ${req.path}:`, error);
  return failure(res, { status: 500, code: 'INTERNAL_ERROR', message: 'Terjadi kesalahan pada server' });
}

module.exports = { notFound, errorHandler };
