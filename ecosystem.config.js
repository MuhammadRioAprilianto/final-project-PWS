// PM2: pm2 start ecosystem.config.js
const common = {
  cwd: __dirname,
  instances: 1,
  autorestart: true,
  max_memory_restart: '300M',
  kill_timeout: 10000,
  time: true,
  env: { NODE_ENV: 'production' },
};

module.exports = {
  apps: [
    { ...common, name: 'eventman-api', script: 'src/server.js' },
    // Hapus aplikasi ini jika gateway memakai Vercel Middleware.
    { ...common, name: 'eventman-gateway', script: 'gateway/server.js' },
  ],
};
