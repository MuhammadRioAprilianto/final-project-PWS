const { success } = require('../utils/response');
const registrationService = require('../services/registration.service');

module.exports = {
  async create(req, res) {
    const data = await registrationService.register(req.validated.params.id, req.user.id, req.validated.body);
    success(res, { status: 201, message: 'Pendaftaran berhasil', data });
  },
  async listMine(req, res) {
    success(res, { data: await registrationService.listMine(req.user.id) });
  },
  async detail(req, res) {
    success(res, { data: await registrationService.getOwned(req.validated.params.id, req.user.id) });
  },
  async update(req, res) {
    const data = await registrationService.update(req.validated.params.id, req.user.id, req.validated.body);
    success(res, { message: 'Data pendaftaran diperbarui', data });
  },
  async remove(req, res) {
    await registrationService.cancel(req.validated.params.id, req.user.id);
    success(res, { message: 'Pendaftaran dibatalkan' });
  },
};
