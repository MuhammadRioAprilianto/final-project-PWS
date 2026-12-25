// Menjalankan API dan gateway sekaligus (lintas sistem operasi, tanpa paket tambahan).
const { spawn } = require('child_process');
const path = require('path');

const watch = process.argv.includes('--watch') ? ['--watch'] : [];
const children = ['src/server.js', 'gateway/server.js'].map((file) =>
  spawn(process.execPath, [...watch, path.resolve(__dirname, '..', file)], { stdio: 'inherit' })
);

let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  process.exitCode = code;
}

children.forEach((child) => child.on('exit', (code) => stop(code || 0)));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
