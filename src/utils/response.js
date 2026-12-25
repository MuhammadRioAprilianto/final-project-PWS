// Seluruh response memakai envelope yang sama.
function success(res, { status = 200, message = 'Berhasil', data = null, meta } = {}) {
  return res.status(status).json({ success: true, message, data, ...(meta && { meta }), requestId: res.req.id });
}

function failure(res, { status, code, message, details }) {
  return res.status(status).json({
    success: false,
    message,
    error: { code, ...(details && { details }) },
    requestId: res.req.id,
  });
}

module.exports = { success, failure };
