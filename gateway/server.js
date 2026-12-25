const env = require('../src/config/env');
const { createGateway } = require('./app');

const server = createGateway().listen(env.gateway.port, env.gateway.host, (error) => {
  if (error) throw error;
  console.log(`[gateway] buka http://localhost:${env.gateway.port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
