import { env } from '../config/env.js';

const REDACT_KEYS = /pass(word)?|secret|token|cookie|authorization|signature|cvv|pin|otp|key/i;

function scrub(val, depth = 0) {
  if (depth > 4 || val == null) return val;
  if (typeof val === 'string') {
    return val
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]')
      .replace(/\b[6-9]\d{9}\b/g, '[PHONE]');
  }
  if (Array.isArray(val)) return val.slice(0, 20).map((v) => scrub(v, depth + 1));
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = REDACT_KEYS.test(k) ? '[REDACTED]' : scrub(v, depth + 1);
    }
    return out;
  }
  return val;
}

function emit(level, msg, meta = {}) {
  if (env.NODE_ENV === 'test' && process.env.LOG_IN_TEST !== 'true') return;
  const record = { time: new Date().toISOString(), level, msg: scrub(String(msg)), ...scrub(meta) };
  const line = env.isProd ? JSON.stringify(record) : `[${record.level.toUpperCase()}] ${record.msg}${Object.keys(meta).length ? ' ' + JSON.stringify(scrub(meta)) : ''}`;
  if (level === 'error') console.error(line);
  else console.log(line);
}

export const logger = {
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
};

// Lightweight optional Sentry HTTP reporter (zero SDK dependency; enabled when SENTRY_DSN is set)
export async function reportError(err, req) {
  if (!env.SENTRY_DSN) return;
  try {
    const u = new URL(env.SENTRY_DSN);
    const key = u.username;
    const projectId = u.pathname.replace(/\//g, '');
    if (!key || !projectId) return;
    const endpoint = `${u.protocol}//${u.host}/api/${projectId}/store/?sentry_version=7&sentry_key=${key}`;
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        level: 'error',
        platform: 'node',
        environment: env.NODE_ENV,
        timestamp: new Date().toISOString(),
        message: scrub(err?.message || 'Unhandled server error'),
        request: req ? { method: req.method, url: req.path } : undefined,
      }),
    });
  } catch {
    // never crash on telemetry failure
  }
}
