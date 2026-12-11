// Run: npm test   (no database needed - tests pure logic & app wiring)
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.JWT_SECRET = 'x'.repeat(40);
process.env.NODE_ENV = 'test';
process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test';

const { createApp } = await import('../src/app.js');
const { safeEqual, slugify } = await import('../src/utils/helpers.js');
const { default: User } = await import('../src/models/User.js');
const { default: Product } = await import('../src/models/Product.js');
const { default: Order } = await import('../src/models/Order.js');

const app = createApp();
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => server.close());

const call = (path, opts = {}) => fetch(base + path, { ...opts, headers: { 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest', ...(opts.headers || {}) } });

test('health endpoint + security headers', async () => {
  const r = await call('/api/health');
  assert.equal(r.status, 200);
  assert.ok(r.headers.get('content-security-policy'));
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('CSRF header required on POST', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403);
});

test('validation rejects weak registration', async () => {
  const r = await call('/api/auth/register', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'bad', password: '123' }) });
  assert.equal(r.status, 400);
  const j = await r.json();
  assert.ok(j.details.length >= 2);
});

test('protected + admin routes need auth', async () => {
  for (const p of ['/api/orders/mine', '/api/admin/stats', '/api/wishlist']) assert.equal((await call(p)).status, 401, p);
});

test('NoSQL operator injection in login is rejected/sanitised', async () => {
  const r = await call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: { $ne: '' }, password: { $ne: '' } }) });
  assert.equal(r.status, 400);
});

test('razorpay webhook rejects bad signature, accepts good one', async () => {
  const body = JSON.stringify({ event: 'ping' });
  const bad = await fetch(base + '/api/payments/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'nope' }, body });
  assert.equal(bad.status, 400);
  const sig = crypto.createHmac('sha256', 'whsec_test').update(body).digest('hex');
  const ok = await fetch(base + '/api/payments/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig }, body });
  assert.equal(ok.status, 200);
});

test('helpers', () => {
  assert.equal(safeEqual('abc', 'abc'), true);
  assert.equal(safeEqual('abc', 'abd'), false);
  assert.equal(slugify('Pink Crystal Earrings!'), 'pink-crystal-earrings');
});

test('models: slug, discount, order number, password never serialised', async () => {
  const p = new Product({ name: 'Test Ring', category: 'Rings', price: 800, mrp: 1000 });
  await p.validate();
  assert.match(p.slug, /^test-ring-/);
  assert.equal(p.discountPercent, 20);
  const o = new Order({ user: new (await import('mongoose')).default.Types.ObjectId(), items: [{ product: p._id, price: 1, qty: 1 }], totalPrice: 1, paymentMethod: 'cod' });
  await o.validate();
  assert.match(o.orderNo, /^GLM-\d{8}-[A-Z0-9]{5}$/);
  const u = new User({ name: 'Aa', email: 'a@b.co', password: 'secret123' });
  assert.equal(u.toJSON().password, undefined);
});
