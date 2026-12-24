const { success } = require('../utils/response');
const aiService = require('../services/ai.service');

module.exports = {
  async chat(req, res) {
    success(res, { data: await aiService.chat(req.validated.body.message, req.user) });
  },
};
