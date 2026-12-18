#!/usr/bin/env node
// Pre-commit & CI secret scanner (zero dependencies).
// Scans git-tracked (or staged) text files for accidental API keys, private keys, DB credentials, or committed .env files.
import { execSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

const stagedOnly = process.argv.includes('--staged');
const cmd = stagedOnly ? 'git diff --cached --name-only --diff-filter=ACM' : 'git ls-files';

let files = [];
try {
  files = execSync(cmd, { encoding: 'utf8' })
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
} catch {
  process.exit(0);
}

const SKIP_EXT = /\.(png|jpg|jpeg|webp|gif|ico|otf|ttf|woff|woff2|pdf|lock)$/i;
const FORBIDDEN_FILES = /(^|\/)\.env(\.(?!example).+)?$/i;

const RULES = [
  ['Private Key Block', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['Live Razorpay Key', /\brzp_live_[A-Za-z0-9]{10,}\b/],
  ['Real Test Razorpay Key', /\brzp_test_(?!x{6,})[A-Za-z0-9]{10,}\b/],
  ['MongoDB Atlas URI with Credentials', /mongodb\+srv:\/\/[^:\s]+:[^@\s]+@/],
  ['Cloudinary Credential URL', /cloudinary:\/\/[0-9]{6,}:[A-Za-z0-9_-]{10,}@[A-Za-z0-9_-]+/],
  ['AWS Access Key', /\bAKIA[0-9A-Z]{16}\b/],
  ['Hardcoded JWT Secret Assignment', /\bJWT_(?:REFRESH_)?SECRET\s*=\s*(?!change_me|['"]?x+['"]?)[A-Za-z0-9+/=_-]{32,}/],
  ['GitHub Personal Access Token', /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
];

const findings = [];

for (const file of files) {
  if (FORBIDDEN_FILES.test(file)) {
    findings.push(`${file}: forbidden environment file staged/tracked`);
    continue;
  }
  if (SKIP_EXT.test(file) || file.endsWith('package-lock.json') || !existsSync(file)) continue;
  const content = readFileSync(path.resolve(file), 'utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const [label, rx] of RULES) {
      if (rx.test(line)) findings.push(`${file}:${idx + 1} — ${label}`);
    }
  });
}

if (findings.length) {
  console.error('\n[SECRET SCAN FAILED] Potential secrets detected:\n - ' + findings.join('\n - ') + '\n');
  process.exit(1);
}
console.log(`[secret-scan] Checked ${files.length} files — 0 secrets found.`);
