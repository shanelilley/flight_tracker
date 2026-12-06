#!/usr/bin/env node
// Runs the API server (tsx watch) and the Vite dev server side by side.
// `--mock` starts the server with the synthetic traffic provider (no network calls).
import { spawn } from 'node:child_process';

const mock = process.argv.includes('--mock');
const env = { ...process.env, FORCE_COLOR: '1' };
if (mock) env.PROVIDERS = 'mock';
env.DATA_DIR ??= mock ? './.data-mock' : './.data';

const tasks = [
  { name: 'server', color: '\x1b[36m', args: ['run', 'dev', '-w', '@flight-tracker/server'] },
  { name: 'web', color: '\x1b[35m', args: ['run', 'dev', '-w', '@flight-tracker/web'] },
];

const children = tasks.map(({ name, color, args }) => {
  const child = spawn('npm', args, {
    env,
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const prefix = `${color}[${name}]\x1b[0m `;
  const pipe = (stream, out) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) out.write(prefix + line + '\n');
    });
  };
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => {
    console.log(`${prefix}exited with code ${code}`);
    shutdown(code ?? 0);
  });
  return child;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (!c.killed) c.kill();
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
