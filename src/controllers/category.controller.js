const { success } = require('../utils/response');
const categoryService = require('../services/category.service');

module.exports = {
  async list(req, res) {
    success(res, { data: await categoryService.list() });
  },
  async create(req, res) {
    success(res, { status: 201, message: 'Kategori dibuat', data: await categoryService.create(req.validated.body) });
  },
  async update(req, res) {
    const category = await categoryService.update(req.validated.params.id, req.validated.body);
    success(res, { message: 'Kategori diperbarui', data: category });
  },
  async remove(req, res) {
    await categoryService.remove(req.validated.params.id);
    success(res, { message: 'Kategori dihapus' });
  },
};
