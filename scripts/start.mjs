// One-command launcher:  node scripts/start.mjs
// Creates server/.env (with random secrets + mock payments), installs deps, seeds DB, starts API + website.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const server = path.join(root, 'server'), client = path.join(root, 'client');
const isWin = process.platform === 'win32';
const npm = isWin ? 'npm.cmd' : 'npm';
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: isWin });

const envFile = path.join(server, '.env');
if (!existsSync(envFile)) {
  copyFileSync(path.join(server, '.env.example'), envFile);
  let t = readFileSync(envFile, 'utf8');
  t = t.replace(/JWT_SECRET=.*/, `JWT_SECRET=${randomBytes(48).toString('hex')}`)
       .replace(/PAYMENT_MOCK=.*/, 'PAYMENT_MOCK=true')
       .replace(/ADMIN_PASSWORD=.*/, 'ADMIN_PASSWORD=Glamarc@Admin2026');
  writeFileSync(envFile, t);
  console.log('\n[setup] server/.env created (mock payments ON, admin: admin@glamarc.in / Glamarc@Admin2026)\n');
}
for (const dir of [server, client]) if (!existsSync(path.join(dir, 'node_modules'))) { console.log(`[setup] installing ${path.basename(dir)}...`); run(npm, ['install'], dir); }

console.log('[setup] seeding database (needs MongoDB running at MONGO_URI in server/.env)...');
const seed = run(npm, ['run', 'seed'], server);
if (seed.status !== 0) { console.error('\nMongoDB se connect nahi hua. MongoDB start karo (ya docker compose up -d) ya server/.env me Atlas MONGO_URI daalo, phir dobara chalao.\n'); process.exit(1); }

const procs = [spawn(npm, ['run', 'dev'], { cwd: server, stdio: 'inherit', shell: isWin }), spawn(npm, ['run', 'dev'], { cwd: client, stdio: 'inherit', shell: isWin })];
console.log('\n  Website: http://localhost:5173      Admin: http://localhost:5173/admin\n');
const stop = () => procs.forEach((p) => p.kill());
process.on('SIGINT', stop); process.on('SIGTERM', stop);
