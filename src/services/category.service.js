const AppError = require('../utils/AppError');
const categoryRepository = require('../repositories/category.repository');

const notFound = () => new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan');

module.exports = {
  list: () => categoryRepository.findAll(),
  create: ({ name }) => categoryRepository.create(name),
  async update(id, { name }) {
    const category = await categoryRepository.update(id, name);
    if (!category) throw notFound();
    return category;
  },
  async remove(id) {
    // Kategori yang masih dipakai event ditolak database (ON DELETE RESTRICT) menjadi 409.
    if (!(await categoryRepository.remove(id))) throw notFound();
  },
};
