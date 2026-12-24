const { z, safeText } = require('./common');

const chatBody = z.strictObject({ message: safeText('Pesan', 2, 300) });

module.exports = { chatBody };
