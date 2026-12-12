// One-command launcher:  node scripts/start.mjs
// Creates server/.env (with random secrets + mock payments), installs deps, seeds DB, starts API + website.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = path.join(root, 'server');
const client = path.join(root, 'client');
const isWin = process.platform === 'win32';
const runNpm = (args, cwd) =>
  isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `npm ${args.join(' ')}`], { cwd, stdio: 'inherit' })
    : spawnSync('npm', args, { cwd, stdio: 'inherit' });
const spawnNpm = (args, cwd) =>
  isWin
    ? spawn('cmd.exe', ['/d', '/s', '/c', `npm ${args.join(' ')}`], { cwd, stdio: 'inherit' })
    : spawn('npm', args, { cwd, stdio: 'inherit' });

const envFile = path.join(server, '.env');
if (!existsSync(envFile)) {
  copyFileSync(path.join(server, '.env.example'), envFile);
  const generatedAdminPass = `Glam-${randomBytes(9).toString('base64url')}!9`;
  let t = readFileSync(envFile, 'utf8');
  t = t
    .replace(/JWT_SECRET=.*/, `JWT_SECRET=${randomBytes(48).toString('hex')}`)
    .replace(/JWT_REFRESH_SECRET=.*/, `JWT_REFRESH_SECRET=${randomBytes(48).toString('hex')}`)
    .replace(/PAYMENT_MOCK=.*/, 'PAYMENT_MOCK=true')
    .replace(/ADMIN_PASSWORD=.*/, `ADMIN_PASSWORD=${generatedAdminPass}`);
  writeFileSync(envFile, t);
  console.log(`\n[setup] server/.env created (mock payments ON, admin: admin@glamarc.in / ${generatedAdminPass})\n`);
}

for (const dir of [server, client]) {
  if (!existsSync(path.join(dir, 'node_modules'))) {
    console.log(`[setup] installing ${path.basename(dir)}...`);
    runNpm(['install'], dir);
  }
}

console.log('[setup] seeding database (needs MongoDB running at MONGO_URI in server/.env)...');
const seed = runNpm(['run', 'seed'], server);
if (seed.status !== 0) {
  console.error(
    '\nCould not connect to MongoDB. Start MongoDB locally (or `docker compose up -d mongo`) or set an Atlas MONGO_URI in server/.env, then retry.\n'
  );
  process.exit(1);
}

const procs = [spawnNpm(['run', 'dev'], server), spawnNpm(['run', 'dev'], client)];
console.log('\n  Website: http://localhost:5173      Admin: http://localhost:5173/admin\n');
const stop = () => procs.forEach((p) => p.kill());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
