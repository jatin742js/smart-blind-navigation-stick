import { execFileSync, spawn } from 'node:child_process';
import { resolve } from 'node:path';

const nodeExecutable = process.execPath;
const rootDirectory = resolve(import.meta.dirname, '..');
const processes = [
  spawn(nodeExecutable, ['--watch', 'server.js'], { cwd: resolve(rootDirectory, 'backend'), stdio: 'inherit' }),
  spawn(nodeExecutable, ['../node_modules/vite/bin/vite.js'], { cwd: resolve(rootDirectory, 'frontend'), stdio: 'inherit' }),
];

const stopProcesses = () => {
  for (const child of processes) {
    if (child.killed) continue;

    if (process.platform === 'win32' && child.pid) {
      try {
        execFileSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' });
      } catch {
        // The child may already have exited during shutdown.
      }
    } else {
      child.kill();
    }
  }
};

process.on('SIGINT', () => {
  stopProcesses();
  process.exit(130);
});

process.on('SIGTERM', () => {
  stopProcesses();
  process.exit(143);
});

for (const child of processes) {
  child.on('exit', (code) => {
    if (code && code !== 130 && code !== 143) {
      stopProcesses();
      process.exit(code);
    }
  });
}