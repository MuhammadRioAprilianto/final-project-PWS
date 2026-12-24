const { success } = require('../utils/response');
const eventService = require('../services/event.service');

module.exports = {
  async list(req, res) {
    const { rows, meta } = await eventService.list(req.validated.query);
    success(res, { data: rows, meta });
  },
  async detail(req, res) {
    success(res, { data: await eventService.getById(req.validated.params.id) });
  },
  async create(req, res) {
    const event = await eventService.create(req.validated.body, req.user.id);
    success(res, { status: 201, message: 'Event dibuat', data: event });
  },
  async update(req, res) {
    const event = await eventService.update(req.validated.params.id, req.validated.body);
    success(res, { message: 'Event diperbarui', data: event });
  },
  async remove(req, res) {
    await eventService.remove(req.validated.params.id);
    success(res, { message: 'Event dihapus' });
  },
  async participants(req, res) {
    success(res, { data: await eventService.listParticipants(req.validated.params.id) });
  },
};
