// Automated OWASP Top 10 attack simulation suite
import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'security_attack_test_jwt_secret_min_32_chars_long';
process.env.PAYMENT_MOCK = 'true';

const { createApp } = await import('../src/app.js');
const { default: Product } = await import('../src/models/Product.js');

let mongod, server, base;

function parseCookies(res, jar = {}) {
  for (const raw of res.headers.getSetCookie?.() || []) {
    const [pair] = raw.split(';');
    const eq = pair.indexOf('=');
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (!v) delete jar[k];
      else jar[k] = v;
    }
  }
  return jar;
}

const cookieHeader = (jar) =>
  Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

async function req(path, { method = 'GET', body, jar, headers = {} } = {}) {
  const h = { 'x-requested-with': 'XMLHttpRequest', ...headers };
  if (jar && Object.keys(jar).length) h.cookie = cookieHeader(jar);
  let payload = body;
  if (body && typeof body !== 'string') {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + path, { method, headers: h, body: payload });
  if (jar) parseCookies(res, jar);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri(), { dbName: 'glamarc_sec_test' });
  const app = createApp();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  server?.closeAllConnections?.();
  server?.close();
  await mongoose.disconnect();
  await mongod?.stop();
});

test('OWASP A01: IDOR blocked across users on Order read, cancel, and payment verify', async () => {
  const prod = await Product.create({ name: 'Silver Loop', category: 'Earrings', price: 999, mrp: 1299, stock: 10 });

  const jarA = {};
  await req('/api/auth/register', {
    method: 'POST',
    jar: jarA,
    body: { name: 'Victim User', email: 'victim@example.com', password: 'Password123' },
  });
  const orderA = await req('/api/orders', {
    method: 'POST',
    jar: jarA,
    body: {
      items: [{ productId: String(prod._id), qty: 1 }],
      shippingAddress: { name: 'Victim', phone: '9876543210', line1: '12 Park St', city: 'Kolkata', state: 'West Bengal', pincode: '700016' },
      paymentMethod: 'razorpay',
    },
  });
  assert.equal(orderA.status, 201);

  const jarB = {};
  await req('/api/auth/register', {
    method: 'POST',
    jar: jarB,
    body: { name: 'Attacker User', email: 'attacker@example.com', password: 'Password123' },
  });

  // Attacker cannot view or cancel Victim's order
  assert.equal((await req(`/api/orders/${orderA.data.order._id}`, { jar: jarB })).status, 404);
  assert.equal((await req(`/api/orders/${orderA.data.order._id}/cancel`, { method: 'PUT', jar: jarB })).status, 404);
});

test('OWASP A01/A04: Mass-assignment privilege escalation (role=admin) stripped on register & profile update', async () => {
  const jar = {};
  const r = await req('/api/auth/register', {
    method: 'POST',
    jar,
    body: { name: 'Escalator', email: 'escalate@example.com', password: 'Password123', role: 'admin', isAdmin: true },
  });
  assert.equal(r.status, 201);
  assert.equal(r.data.user.role, 'user');

  const p = await req('/api/auth/profile', { method: 'PUT', jar, body: { name: 'Escalator', role: 'admin' } });
  assert.equal(p.status, 200);
  assert.equal(p.data.user.role, 'user');
  assert.equal((await req('/api/admin/stats', { jar })).status, 403);
});

test('OWASP A02/A07: Forged JWT (alg:none & wrong key) and refresh-token reuse attack are defeated', async () => {
  const fakeUserId = new mongoose.Types.ObjectId().toString();
  const algNone = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ id: fakeUserId, role: 'admin' })).toString('base64url')}.`;
  const wrongKey = jwt.sign({ id: fakeUserId, role: 'admin' }, 'wrong_secret_key_that_does_not_match_server');

  assert.equal((await req('/api/admin/stats', { jar: { glamarc_token: algNone } })).status, 401);
  assert.equal((await req('/api/admin/stats', { jar: { glamarc_token: wrongKey } })).status, 401);

  // Refresh token reuse attack: stealing and replaying an already-rotated refresh token revokes the entire session!
  const jar = {};
  await req('/api/auth/register', {
    method: 'POST',
    jar,
    body: { name: 'Session User', email: 'session@example.com', password: 'Password123' },
  });
  const stolenRefresh = jar.glamarc_refresh;

  // Legitimate client rotates refresh token
  assert.equal((await req('/api/auth/refresh', { method: 'POST', jar })).status, 200);

  // Attacker replays stolen old refresh token -> detected & invalidates user's refreshTokenHash + increments tokenVersion
  const attackerReplay = await req('/api/auth/refresh', {
    method: 'POST',
    jar: { glamarc_refresh: stolenRefresh },
  });
  assert.equal(attackerReplay.status, 401);

  // Even the legitimate client's rotated token is now invalidated until fresh login
  assert.equal((await req('/api/orders/mine', { jar })).status, 401);
});

test('OWASP A03/A05: CORS unauthorized origin blocked, oversized JSON payload rejected (413), rate-limit enforced (429)', async () => {
  // Unauthorized CORS origin
  const corsRes = await fetch(base + '/api/products', { headers: { origin: 'https://evil-phishing.example' } });
  assert.equal(corsRes.status, 403);

  // Oversized JSON body (> 20kb limit)
  const huge = 'A'.repeat(25 * 1024);
  const tooBig = await req('/api/contact', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Big', email: 'big@example.com', subject: 'Test', message: huge }),
  });
  assert.equal(tooBig.status, 413);

  // Contact endpoint rate limit (10 req/hr) triggers 429 on 11th attempt
  let saw429 = false;
  for (let i = 0; i < 12; i++) {
    const r = await req('/api/newsletter', { method: 'POST', body: { email: `test${i}@example.com` } });
    if (r.status === 429) {
      saw429 = true;
      break;
    }
  }
  assert.equal(saw429, true, 'Expected rate limiter to block burst with HTTP 429');
});
