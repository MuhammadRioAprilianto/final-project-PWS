const AppError = require('../utils/AppError');

// Hasil validasi disimpan di req.validated; controller tidak membaca input mentah.
const validate = (schemas) => (req, res, next) => {
  req.validated = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || part,
        message: issue.message,
      }));
      return next(new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid', details));
    }
    req.validated[part] = result.data;
  }
  return next();
};

module.exports = validate;
